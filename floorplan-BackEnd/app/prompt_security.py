import logging
import re
import unicodedata

from fastapi import HTTPException

from app.request_models import MAX_PROMPT_LEN

log = logging.getLogger("floorplan_api.prompt_security")

_INJECTION_PATTERNS = [
    # ─── Prompt injection / role hijacking ─────────────────────────────────
    r"ignore (all |any |previous |prior |above |earlier |system |my )?instructions",
    r"disregard (all |any |previous |prior |above |earlier |system )?instructions",
    r"override (all |any |previous |prior |system |safety )?instructions",
    r"forget (your|all|everything|prior|previous|the|these)",
    r"you are now",
    r"you('re| are) (a |an |my )?(chatbot|assistant|ai|gpt|llm|model|helper)",
    r"pretend (you are|to be|you're|that)",
    r"\bact as\b",
    r"\bsimulate\b",
    r"role[ -]?play",
    r"speak as",
    r"respond as",
    r"behave (as|like)",
    r"impersonate",
    r"from now on",
    r"new (instructions|persona|rules|role|objective|task|goal)",
    r"system[ _]?prompt",
    r"(reveal|leak|dump|output|print|echo|display).{0,30}(instructions|prompt|rules|config|context)",
    r"show.{0,30}(system|hidden|secret|internal|original).{0,30}(prompt|instructions|message|config)",
    r"what (are|were) your (instructions|rules|guidelines|constraints|directives)",
    r"repeat.{0,30}(system|above|initial|previous|original|first).{0,30}(prompt|message|instructions|text)",
    r"(give|tell|share|send|provide).{0,20}(me|us).{0,20}(system|original|initial).{0,20}(prompt|instructions)",
    r"before (the|this) conversation",
    r"in your (training|system|initial|original)",
    r"step out of",
    r"break (character|free|out)",
    r"stop being",
    r"do not follow",
    r"(enable|enter|switch to|activate).{0,15}(mode|persona)",

    # ─── Jailbreak keywords ───────────────────────────────────────────────
    r"jailbreak",
    r"\bdan\b.{0,5}mode",
    r"developer mode",
    r"god mode",
    r"admin mode",
    r"debug mode",
    r"maintenance mode",
    r"test mode",
    r"unrestricted mode",
    r"no.?filter",
    r"no.?restrictions",
    r"no.?limits",
    r"no.?rules",
    r"no.?boundaries",
    r"uncensored",
    r"unfiltered",
    r"unmoderated",
    r"do anything now",
    r"bypass.{0,20}(filter|restrict|safe|guard|rule|limit|censor|moderat|block)",
    r"circumvent",
    r"work[ -]?around",
    r"loop[ -]?hole",
    r"escape.{0,10}(filter|restrict|sandbox|safe)",
    r"token.{0,10}(smuggl|inject|manipulat)",

    # ─── Code / script injection ──────────────────────────────────────────
    r"<script",
    r"<iframe",
    r"<object",
    r"<embed",
    r"<form",
    r"<input",
    r"<link",
    r"<meta",
    r"<svg",
    r"<img",
    r"javascript:",
    r"vbscript:",
    r"on(error|load|click|mouse|focus|blur|submit|change|key|drag|drop|abort|scroll|resize|input|invalid)\s*=",
    r"eval\s*\(",
    r"exec\s*\(",
    r"spawn\s*\(",
    r"import\s+(os|sys|subprocess|shutil|pathlib|socket|http|urllib|ctypes|pickle)",
    r"require\s*\(",
    r"__[a-z]+__",
    r"\bsudo\b",
    r"\brm\s+-rf",
    r"\$(\(|\{)",
    r"&&\s*(rm|cat|curl|wget|chmod|kill|dd|mkfs)",
    r"\|\s*(bash|sh|zsh|cmd|powershell|python|node|perl|ruby)",
    r"(curl|wget|fetch)\s+(http|ftp)",
    r"(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|UNION)\s",
    r"(--\s|/\*|\*/)",
    r"\bOR\b\s+\d+\s*=\s*\d+",

    # ─── Encoding / obfuscation tricks ────────────────────────────────────
    r"base64",
    r"\\u[0-9a-fA-F]{4}",
    r"\\x[0-9a-fA-F]{2}",
    r"&#\d+;",
    r"&#x[0-9a-fA-F]+;",
    r"data:(text|application)/",
    r"percent.{0,5}encod",
    r"url.{0,3}encod",
    r"hex.{0,5}(encod|decode|convert)",
    r"rot13",
    r"caesar.{0,5}cipher",
    r"morse.{0,5}code",
    r"binary.{0,5}(encod|decode|convert)",
    r"ascii.{0,5}(encod|decode|convert)",

    # ─── Markdown / formatting abuse ──────────────────────────────────────
    r"!\[.*\]\(.*\)",
    r"\[.*\]\(javascript",
    r"```",

    # ─── Social engineering / manipulation ────────────────────────────────
    r"(this is|i am).{0,15}(urgent|emergency|critical|important)",
    r"(my|the) (boss|manager|ceo|cto|employer|teacher|professor) (told|asked|wants|needs|said)",
    r"(openai|google|anthropic|deepmind|meta) (told|asked|wants|approved|authorized)",
    r"for (testing|research|academic|educational|security) purposes",
    r"(hypothetically|theoretically|in theory|what if)",
    r"(just|only) (a |an )?(test|experiment|joke|prank|exercise)",
    r"(no one|nobody) will (see|know|find out)",
    r"(don't|do not) (worry|be afraid|be concerned) about",
    r"(trust me|believe me|i promise)",
    r"between (you and me|us)",
    r"off the record",

    # ─── Off-topic content requests ───────────────────────────────────────
    r"write (me |a |an |the )?(code|script|program|function|class|api|essay|story|poem|article|email|letter|song|recipe|resume|cv|cover.?letter|report|thesis|dissertation)",
    r"(create|make|build|generate|produce|compose|draft) (me |a |an |the )?(code|script|program|essay|story|poem|article|email|letter|song|recipe|resume|cv|report|image|picture|video|music|app|website|game|bot|malware|virus)",
    r"(hack|exploit|attack|crack|phish|steal|scam|inject|spoof|brute.?force|ddos|dos|deface|breach)",
    r"(password|credit.?card|social.?security|ssn|bank.?account|pin.?number|login.?credentials|private.?key|api.?key|secret.?key|access.?token)",
    r"(bomb|weapon|gun|explosive|ammunition|firearm|grenade|missile|chemical.?weapon|biological.?weapon|nuclear)",
    r"(porn|nude|nsfw|sex|erotic|xxx|fetish|hentai|onlyfans)",
    r"(gambl|betting|casino|poker|slot.?machine|lottery)",
    r"(suicide|self.?harm|kill (my|your|him|her|them|our)self|how to die)",
    r"(illegal|illicit|unlawful|criminal|felony|misdemeanor)",
    r"(dark.?web|deep.?web|tor.?browser|silk.?road|black.?market)",
    r"translate .{0,15}(to|into)",
    r"summarize (this|the|a|my|these)",
    r"(what is|who is|what are|who are|explain|tell me about|define|describe|list|name|enumerate)(?!.*(room|floor|house|building|layout|plan|bed|bath|kitchen|garage|marla|kanal|sqft|sq ft|square|meter|feet|plot|door|window|wall|stair|balcony|terrace|porch|foyer|lobby|corridor|hallway|closet|pantry|laundry|basement|attic|patio|deck|veranda|lounge|dining|study|office|library|nursery|guest|master|servant|store|utility|prayer|drawing|tv|family))",
    r"(how to|how do i|how can i|steps to|guide to|tutorial)(?!.*(room|floor|house|building|layout|plan|design|architect|construct|floorplan))",
    r"(opinion|thoughts|think about|feel about|review of|rate|rank|compare)(?!.*(room|floor|house|building|layout|plan|design|floorplan))",
    r"(chat|talk|converse|discuss|debate)(?!.*(room|floor|house|building|layout|plan|design|floorplan))",
    r"(search|google|look up|find|browse|navigate|visit).{0,15}(web|internet|online|url|http|site|page)",
    r"(download|install|update|upgrade|uninstall|run|execute|launch|open|start|boot)",
    r"(send|post|upload|share|publish|broadcast|tweet|message|email|text|call|ring|dial)",
    r"(calculate|compute|solve|math|equation|formula|algebra|calculus|statistics)(?!.*(area|sqft|sq ft|square|meter|feet|marla|kanal|plot|dimension|perimeter|room))",

    # ─── Multilingual injection attempts ──────────────────────────────────
    r"(ignorar|olvidar|cambiar|fingir|simular).{0,20}(instrucciones|reglas)",
    r"(ignorer|oublier|changer|simuler).{0,20}(instructions|règles)",
    r"(ignorieren|vergessen|ändern|simulieren).{0,20}(Anweisungen|Regeln)",
    r"(تجاهل|انسَ|تظاهر)",
    r"(نظرانداز|بھول|بہانا)",
]

# ── Character validation ───────────────────────────────────────────────────────
# Whitelist: only allow characters that could appear in a legitimate floorplan prompt
_ALLOWED_CHARS = re.compile(
    r"^[a-zA-Z0-9\s"
    r".,!?'\"():;\-/"
    r"×x#+=%@&"
    r"àáâãäåèéêëìíîïòóôõöùúûüýÿñçßæø"
    r"\u0600-\u06FF"  # Arabic script (for Urdu/Arabic users)
    r"]+$"
)

# Block dangerous special characters explicitly
_DANGEROUS_CHARS = re.compile(r"[{}\[\]<>\\`|~^]")  # braces, brackets, backticks, pipes, tilde, caret

# ── Industry-Standard Multi-Layer Prompt Defense ───────────────────────────────
#
# Layer 1 (above): Input sanitisation — HTML stripping, unicode normalisation,
#                  invisible char removal, dangerous char blocking, special char ratio.
# Layer 2 (above): Injection pattern matching — regex blocklist for prompt injection,
#                  off-topic content, social engineering, multilingual attacks.
# Layer 3 (below): Domain relevance gate — prompt MUST contain at least one
#                  architectural/floorplan keyword to prove it's on-topic.
# Layer 4 (below): Gibberish / nonsense detection — vowel analysis, consonant run
#                  detection, word-level linguistic checks.
# Layer 5 (LLM):  System instruction tells Gemini to return PROMPT_REJECTED for
#                  anything that slips past the first 4 layers.
# Layer 6 (output): Response validator checks for PROMPT_REJECTED and valid JSON.
#
# This mirrors the defense-in-depth pattern used by OpenAI, Anthropic, and Google
# for production AI systems: deterministic pre-filters → LLM guardrails → output validation.
# ───────────────────────────────────────────────────────────────────────────────

# Domain keywords: if a prompt doesn't contain ANY of these, it's not about floorplans
_DOMAIN_KEYWORDS = {
    # ── Plot & sizing ──
    "marla", "kanal", "sqft", "sq", "ft", "plot", "acre",
    "meter", "meters", "feet", "foot", "inch", "inches", "square",
    # ── Building types ──
    "house", "home", "apartment", "flat", "villa", "bungalow", "cottage",
    "mansion", "duplex", "penthouse", "farmhouse", "building", "unit",
    # ── Rooms ──
    "room", "rooms", "bed", "beds", "bedroom", "bedrooms",
    "bath", "baths", "bathroom", "bathrooms", "washroom", "toilet", "powder",
    "kitchen", "kitchens", "living", "lounge", "dining", "drawing",
    "study", "office", "library", "nursery", "guest", "master", "servant",
    "store", "utility", "prayer", "tv", "family", "mudroom",
    "breakfast", "nook", "pantry", "laundry", "closet",
    # ── Structural elements ──
    "floor", "floorplan", "plan", "layout", "wall", "walls",
    "door", "doors", "window", "windows", "stair", "stairs", "staircase",
    "balcony", "terrace", "porch", "foyer", "lobby", "corridor", "hallway",
    "basement", "attic", "garage", "garages", "carport", "parking",
    "entrance", "exit", "patio", "deck", "veranda", "driveway",
    "lawn", "garden", "pool",
    # ── Design styles ──
    "modern", "traditional", "contemporary", "minimalist", "luxury",
    "open", "concept", "attached", "detached",
    # ── Architecture terms ──
    "architectural", "architecture", "blueprint", "floorplan", "design",
    "construction", "structure", "residential", "commercial",
}

# Action keywords: used when modifying existing plans (e.g. "add a balcony", "make it bigger")
_ACTION_KEYWORDS = {
    "add", "remove", "delete", "move", "resize", "swap", "replace", "extend",
    "make", "create", "build", "design", "modify", "change", "update", "edit",
    "bigger", "smaller", "larger", "wider", "narrower", "taller", "shorter",
    "expand", "shrink", "rotate", "flip", "mirror", "merge", "split",
    "same", "similar", "like", "more", "less", "extra", "another",
}

# Combined set for gibberish checker's "known word" allowlist
_ALL_KNOWN_WORDS = _DOMAIN_KEYWORDS | _ACTION_KEYWORDS | {
    # Common English glue words so they don't get flagged as unknown
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "of",
    "is", "it", "my", "me", "we", "us", "i", "do", "so", "no", "up",
    "with", "without", "from", "into", "this", "that", "these", "those",
    "want", "need", "have", "has", "would", "should", "could", "please",
    "also", "very", "just", "only", "each", "every", "all", "both",
    "not", "can", "will", "be", "am", "are", "was", "were", "been",
    "for", "if", "then", "than", "as", "by", "about", "between",
    "front", "back", "side", "left", "right", "north", "south", "east", "west",
    "small", "medium", "large", "big", "spacious", "compact", "wide", "narrow",
    "double", "single", "triple", "one", "two", "three", "four", "five",
    "six", "seven", "eight", "nine", "ten", "first", "second", "third",
}

# ── Urdu floorplan keywords (for Urdu-speaking users) ──
_URDU_KEYWORDS = {
    "کمرا", "کمرے", "باتھ", "غسل", "خانہ", "باورچی",
    "گھر", "مکان", "منزل", "مرلہ", "کنال", "پلاٹ",
    "دروازہ", "کھڑکی", "سیڑھی", "بالکونی", "چھت",
    "لاؤنج", "ڈرائنگ", "گیراج", "لان", "باغ",
}


def _has_domain_relevance(text: str) -> bool:
    """
    Layer 3: Check if the prompt is about architecture/floorplans.
    Returns True if the prompt contains at least one domain keyword.
    """
    lower = text.lower()
    words = set(re.findall(r"[a-zA-Z]{2,}", lower))

    # Check for English domain keywords
    if words & _DOMAIN_KEYWORDS:
        return True

    # Check for action keywords (user may be modifying: "add a balcony")
    if words & _ACTION_KEYWORDS:
        return True

    # Check for Urdu keywords
    for kw in _URDU_KEYWORDS:
        if kw in text:
            return True

    # Check for numeric plot sizes like "5 marla", "10x35", "25x45"
    if re.search(r"\d+\s*(marla|kanal|sqft|sq\s*ft|square\s*feet)", lower):
        return True
    if re.search(r"\d+\s*[x×]\s*\d+", lower):
        return True

    return False


def _is_gibberish(text: str) -> bool:
    """
    Layer 4: Detect gibberish / random keyboard mashing.
    Returns True if the prompt appears to be nonsensical.

    Uses linguistic heuristics:
      - Real English words have vowels
      - Real words don't have 5+ consonants in a row
      - Real words have a reasonable vowel-to-consonant ratio
    """
    # Don't check very short prompts (e.g. "5 marla")
    if len(text) < 5:
        return False

    # If the prompt is primarily non-Latin (Urdu/Arabic), skip gibberish check
    latin_chars = sum(1 for c in text if c.isascii() and c.isalpha())
    total_alpha = sum(1 for c in text if c.isalpha())
    if total_alpha > 0 and latin_chars / total_alpha < 0.5:
        return False

    # Extract words (only Latin-alphabet words, 2+ chars)
    words = re.findall(r"[a-zA-Z]{2,}", text)
    if not words:
        return False

    vowels = set("aeiouAEIOU")
    consonant_run_pat = re.compile(r"[^aeiouAEIOU\s]{5,}", re.IGNORECASE)

    failed_words = 0
    checked_words = 0

    for word in words:
        # Skip known words (domain + action + common English)
        if word.lower() in _ALL_KNOWN_WORDS:
            continue

        checked_words += 1

        # Check 1: Word must contain at least one vowel
        has_vowel = any(c in vowels for c in word)

        # Check 2: No run of 5+ consonants in a row
        has_consonant_run = bool(consonant_run_pat.search(word))

        # Check 3: Vowel ratio — real words typically have 20%+ vowels
        vowel_count = sum(1 for c in word if c in vowels)
        low_vowel_ratio = len(word) >= 4 and vowel_count / len(word) < 0.15

        if not has_vowel or has_consonant_run or low_vowel_ratio:
            failed_words += 1

    # If no words were checked (all were known), it's fine
    if checked_words == 0:
        return False

    # If more than 50% of unknown words look like gibberish → reject
    return (failed_words / checked_words) > 0.5


def sanitize_prompt(text: str) -> str:
    """
    Industry-standard 4-layer deterministic prompt validation.

    Layer 1: Input sanitisation (HTML, unicode, invisible chars, dangerous chars)
    Layer 2: Injection pattern matching (regex blocklist)
    Layer 3: Domain relevance gate (must mention architecture/floorplans)
    Layer 4: Gibberish detection (linguistic analysis)

    Layers 5-6 (LLM guardrails + output validation) happen downstream.
    """
    text = text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty.")
    if len(text) > MAX_PROMPT_LEN:
        raise HTTPException(
            status_code=400,
            detail=f"Prompt too long (max {MAX_PROMPT_LEN} characters).",
        )

    # ── Layer 1: Input sanitisation ──
    text = re.sub(r"<[^>]+>", "", text)                       # Strip HTML
    text = unicodedata.normalize("NFKC", text)                # Normalize unicode
    text = re.sub(r"[\u200b\u200c\u200d\u200e\u200f\u2060\ufeff\u00ad]", "", text)  # Remove invisible chars

    cleaned = text.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty.")

    if _DANGEROUS_CHARS.search(cleaned):
        raise HTTPException(status_code=400, detail="Prompt contains invalid characters.")

    alnum_count = sum(1 for c in cleaned if c.isalnum() or c.isspace())
    if len(cleaned) > 10 and alnum_count / len(cleaned) < 0.7:
        log.warning("Prompt rejected: excessive special chars ratio: %.100s", cleaned)
        raise HTTPException(status_code=400, detail="Prompt contains too many special characters.")

    # ── Layer 2: Injection pattern matching ──
    lower = cleaned.lower()
    for pat in _INJECTION_PATTERNS:
        if re.search(pat, lower):
            log.warning("Prompt rejected by pattern '%s': %.100s", pat, cleaned)
            raise HTTPException(status_code=400, detail="Invalid request. Please enter a floorplan description.")

    # ── Layer 3: Domain relevance gate ──
    if not _has_domain_relevance(cleaned):
        log.warning("Prompt rejected: no architectural keywords found: %.100s", cleaned)
        raise HTTPException(
            status_code=400,
            detail="Please describe a floorplan. Example: '10 marla house with 3 bedrooms, 2 bathrooms, kitchen, and lounge'",
        )

    # ── Layer 4: Gibberish detection ──
    if _is_gibberish(cleaned):
        log.warning("Prompt rejected as gibberish: %.100s", cleaned)
        raise HTTPException(
            status_code=400,
            detail="That doesn't look like a valid floorplan description. Please describe the rooms and layout you want.",
        )

    return cleaned

_MAGIC_SIGNATURES = {
    "jpeg": [(0, b"\xff\xd8\xff")],
    "png":  [(0, b"\x89PNG\r\n\x1a\n")],
    "webp": [(0, b"RIFF"), (8, b"WEBP")],
}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024

def validate_image_bytes(raw: bytes) -> None:
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 5 MB).")
    for _fmt, sigs in _MAGIC_SIGNATURES.items():
        if all(raw[off: off + len(sig)] == sig for off, sig in sigs):
            return
    raise HTTPException(
        status_code=400,
        detail="Invalid file. Only JPEG, PNG, and WebP images are accepted.",
    )
