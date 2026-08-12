import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import os
import json  


ROOMS = {
    "BEDROOM":  (174, 198, 207), 
    "LIVING":   (255, 218, 193), 
    "KITCHEN":  (255, 215,   0), 
    "BATHROOM": (181, 234, 215), 
    "BALCONY":  (199, 206, 234), 
    #"VERANDA":  (212, 165, 165), 
    #"GARDEN":   (144, 238, 144), 
    #"STORAGE":  (211, 211, 211), 
    #"STAIR":    (240, 230, 140), 
    #"POOL":     (135, 206, 235), 
}

ROOM_FILLS = {
    "BEDROOM":  (245, 245, 245),
    "LIVING":   (255, 255, 255),
    "KITCHEN":  (240, 240, 240),
    "BATHROOM": (230, 240, 245),
    "BALCONY":  (250, 250, 250),
    #"VERANDA":  (250, 250, 250),
    #"GARDEN":   (240, 250, 240),
    #"STORAGE":  (235, 235, 235),
    #"STAIR":    (245, 245, 240),
    #"POOL":     (230, 245, 255),
}

WALL_COLOR   = (30,  30,  30)
DOOR_COLOR   = (255, 140,  0)
WINDOW_COLOR = (0,  191, 255)
TOLERANCE    = 40
PX_PER_METER = 50.0

def color_mask(img_bgr, target_rgb, tolerance=TOLERANCE):
    target_bgr = np.array([target_rgb[2], target_rgb[1], target_rgb[0]], dtype=np.float32)
    diff = np.abs(img_bgr.astype(np.float32) - target_bgr)
    return (diff.max(axis=2) < tolerance).astype(np.uint8) * 255

def get_exclusive_masks(img_bgr, tolerance=TOLERANCE):
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
    masks = {}
    dists = []
    names = list(ROOMS.keys())
    for name in names:
        target = np.array(ROOMS[name], dtype=np.float32)
        dist = np.linalg.norm(img_rgb - target, axis=2)
        dists.append(dist)
    dists = np.stack(dists, axis=-1)
    min_dist_idx = np.argmin(dists, axis=-1)
    min_dist_val = np.min(dists, axis=-1)
    for i, name in enumerate(names):
        masks[name] = ((min_dist_idx == i) & (min_dist_val < tolerance)).astype(np.uint8) * 255
    return masks

def build_global_mapping(values, tol=25):
    mapping = {}
    if not values: return mapping
    vals = sorted(values)
    clusters = []
    curr_cluster = [vals[0]]
    for v in vals[1:]:
        if v - curr_cluster[-1] <= tol:
            curr_cluster.append(v)
        else:
            clusters.append(curr_cluster)
            curr_cluster = [v]
    clusters.append(curr_cluster)
    for cluster in clusters:
        avg = int(np.mean(cluster))
        for v in cluster:
            mapping[v] = avg
    return mapping

def snap_and_clean_polygon(mapped_pts):
    if len(mapped_pts) < 3:
        return mapped_pts
    ortho_poly = []
    for j in range(len(mapped_pts)):
        p1 = mapped_pts[j]
        p2 = mapped_pts[(j+1) % len(mapped_pts)]
        ortho_poly.append(p1)
        if p1[0] != p2[0] and p1[1] != p2[1]:
            if abs(p1[0] - p2[0]) > abs(p1[1] - p2[1]): ortho_poly.append((p2[0], p1[1]))
            else: ortho_poly.append((p1[0], p2[1]))
    clean_poly = []
    for i in range(len(ortho_poly)):
        p0 = clean_poly[-1] if clean_poly else ortho_poly[-1]
        p1 = ortho_poly[i]
        p2 = ortho_poly[(i+1) % len(ortho_poly)]
        cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0])
        if cross != 0: clean_poly.append(p1)
    final_poly = []
    for pt in clean_poly:
        if not final_poly or final_poly[-1] != pt: final_poly.append(pt)
    if len(final_poly) > 1 and final_poly[0] == final_poly[-1]: final_poly.pop()
    return final_poly

def load_font(size, bold=False):
    paths = [
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for p in paths:
        try: return ImageFont.truetype(p, size)
        except: continue
    return ImageFont.load_default()

def auto_punch_doors(room_polys, door_positions, w, h):
    return door_positions

def draw_cad_furniture(draw, room_name, cx, cy, rw, rh):
    """ Dynamically sketches smaller CAD-style furniture based on room scale. """
    base_w = min(rw * 0.2, 30)
    base_h = min(rh * 0.2, 35)
    
    line_col = (130, 130, 130)
    fill_col = (250, 250, 250)
    
    if "BEDROOM" in room_name:
        bed_w, bed_h = base_w * 1.2, base_h * 1.3
        draw.rectangle([cx - bed_w/2, cy - bed_h/2, cx + bed_w/2, cy + bed_h/2], fill=fill_col, outline=line_col)
        pw, ph = bed_w * 0.35, bed_h * 0.2
        draw.rectangle([cx - bed_w/2 + 2, cy - bed_h/2 + 2, cx - 2, cy - bed_h/2 + 2 + ph], fill=(255,255,255), outline=line_col)
        draw.rectangle([cx + 2, cy - bed_h/2 + 2, cx + bed_w/2 - 2, cy - bed_h/2 + 2 + ph], fill=(255,255,255), outline=line_col)
        draw.line([(cx - bed_w/2, cy - bed_h/2 + ph + 4), (cx + bed_w/2, cy - bed_h/2 + ph + 4)], fill=line_col)

    elif "LIVING" in room_name:
        sofa_w, sofa_h = base_w * 1.6, base_h * 0.4
        sy = cy - 15 
        draw.rectangle([cx - sofa_w/2, sy - sofa_h/2, cx + sofa_w/2, sy + sofa_h/2], fill=fill_col, outline=line_col)
        draw.rectangle([cx - sofa_w/2, sy - sofa_h/2, cx - sofa_w/2 + sofa_w*0.15, sy + sofa_h/2], outline=line_col)
        draw.rectangle([cx + sofa_w/2 - sofa_w*0.15, sy - sofa_h/2, cx + sofa_w/2, sy + sofa_h/2], outline=line_col)
        table_w, table_h = base_w * 0.7, base_h * 0.3
        draw.rectangle([cx - table_w/2, sy + sofa_h/2 + 3, cx + table_w/2, sy + sofa_h/2 + 3 + table_h], fill=(240,240,240), outline=line_col)

    elif "KITCHEN" in room_name:
        island_w, island_h = base_w * 1.2, base_h * 0.5
        iy = cy - 10
        draw.rectangle([cx - island_w/2, iy - island_h/2, cx + island_w/2, iy + island_h/2], fill=fill_col, outline=line_col)
        bw = min(4, island_w * 0.1)
        draw.ellipse([cx - bw*2 - 1, iy - bw, cx - 1, iy + bw], outline=line_col)
        draw.ellipse([cx + 1, iy - bw, cx + bw*2 + 1, iy + bw], outline=line_col)

    elif "BATHROOM" in room_name:
        tub_w, tub_h = base_w * 0.6, base_h * 1.0
        by = cy - 8
        draw.rectangle([cx - tub_w/2, by - tub_h/2, cx + tub_w/2, by + tub_h/2], fill=fill_col, outline=line_col)
        draw.ellipse([cx - tub_w/2 + 2, by - tub_h/2 + 2, cx + tub_w/2 - 2, by + tub_h/2 - 2], outline=line_col)

def process_floor_plan(input_path, output_dir, base_name, title="FLOOR PLAN", show_furniture=True, show_details=True):
    os.makedirs(output_dir, exist_ok=True)
    img_bgr = cv2.imread(input_path)
    if img_bgr is None: return

    img_bgr = img_bgr[70:, :]
    h, w = img_bgr.shape[:2]

    raw_polys = []
    all_x, all_y = [], []
    exclusive_masks = get_exclusive_masks(img_bgr)
    
    for room_name, mask in exclusive_masks.items():
        kernel  = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 15))
        mask    = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
        mask    = cv2.morphologyEx(mask, cv2.MORPH_OPEN,  kernel)
        
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        valid   = sorted([c for c in contours if cv2.contourArea(c) > 5000], key=cv2.contourArea, reverse=True)
        
        for c in valid:
            epsilon = 0.02 * cv2.arcLength(c, True)
            approx = cv2.approxPolyDP(c, epsilon, True)
            if len(approx) >= 3:
                raw_polys.append((room_name, approx, c))
                for pt in approx:
                    all_x.append(pt[0][0])
                    all_y.append(pt[0][1])

    map_x = build_global_mapping(all_x, tol=25)
    map_y = build_global_mapping(all_y, tol=25)

    room_polys = []
    for idx, (room_name, approx, orig_c) in enumerate(raw_polys):
        mapped_pts = [(map_x[pt[0][0]], map_y[pt[0][1]]) for pt in approx]
        final_poly = snap_and_clean_polygon(mapped_pts)
        if len(final_poly) < 3: continue

        M = cv2.moments(orig_c)
        if M["m00"] != 0: cx, cy = int(M["m10"] / M["m00"]), int(M["m01"] / M["m00"])
        else: cx, cy = final_poly[0]
            
        _, _, rw, rh = cv2.boundingRect(orig_c)
        room_polys.append((room_name, final_poly, cx, cy, rw, rh, idx, len(raw_polys)))

    door_positions, win_positions = [], []
    kernel2 = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 2))
    
    door_mask = cv2.erode(color_mask(img_bgr, DOOR_COLOR, tolerance=40), kernel2, iterations=1)
    door_contours, _ = cv2.findContours(door_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in door_contours:
        if cv2.contourArea(c) > 150:
            x, y, dw, dh = cv2.boundingRect(c)
            door_positions.append((x + dw//2, y + dh//2))

    win_mask = cv2.erode(color_mask(img_bgr, WINDOW_COLOR, tolerance=30), kernel2, iterations=1)
    win_contours, _  = cv2.findContours(win_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in win_contours:
        if cv2.contourArea(c) > 80:
            x, y, ww, wh = cv2.boundingRect(c)
            win_positions.append((x + ww//2, y + wh//2))

    door_positions = auto_punch_doors(room_polys, door_positions, w, h)

    canvas = Image.new("RGB", (w, h), (255, 255, 255))
    draw   = ImageDraw.Draw(canvas)

    for room_name, poly, cx, cy, rw, rh, idx, total in room_polys:
        fill = ROOM_FILLS.get(room_name, (255, 255, 255))
        draw.polygon(poly, fill=fill)

    if show_furniture:
        for room_name, poly, cx, cy, rw, rh, idx, total in room_polys:
            draw_cad_furniture(draw, room_name, cx, cy, rw, rh)

    for room_name, poly, cx, cy, rw, rh, idx, total in room_polys:
        poly_loop = poly + [poly[0]] 
        draw.line(poly_loop, fill=WALL_COLOR, width=3)

    if show_details:
        for cx, cy in win_positions:
            draw.rectangle([cx-10, cy-10, cx+10, cy+10], fill=(255, 255, 255))
            draw.line([(cx-8, cy-2), (cx+8, cy-2)], fill=(0, 191, 255), width=1)
            draw.line([(cx-8, cy+2), (cx+8, cy+2)], fill=(0, 191, 255), width=1)

        for cx, cy in door_positions:
            draw.rectangle([cx-10, cy-10, cx+10, cy+10], fill=(255, 255, 255))
            draw.line([(cx-8, cy-8), (cx-8, cy+8)], fill=(20, 20, 20), width=1)
            draw.arc([cx-8, cy-8, cx+8, cy+8], start=270, end=90, fill=(180, 180, 180), width=1)

        room_counters = {}
        for room_name, poly, cx, cy, rw, rh, idx, total in room_polys:
            room_counters[room_name] = room_counters.get(room_name, 0) + 1
            total_of_this_type = sum(1 for p in raw_polys if p[0] == room_name)
            
            label = f"{room_name} {room_counters[room_name]}" if total_of_this_type > 1 else room_name
            dim_str = f"{rw / PX_PER_METER:.1f} x {rh / PX_PER_METER:.1f} m"
            
            base_size = 12 if rw >= 130 and rh >= 130 else 8
            font_label = load_font(base_size, bold=True)
            font_dim   = load_font(max(6, base_size - 3))
            
            final_cy = cy + min(25, rh // 3)
            bbox = draw.textbbox((cx, final_cy), label, font=font_label, anchor="mm")
            draw.rectangle([bbox[0]-2, bbox[1]-2, bbox[2]+2, bbox[3]+2], fill=(255,255,255,200))
            draw.text((cx, final_cy), label, fill=(40, 40, 40), font=font_label, anchor="mm")
            draw.text((cx, final_cy + (base_size + 4)), dim_str, fill=(100, 100, 100), font=font_dim, anchor="mm")

    final = canvas
    png_path = os.path.join(output_dir, f"{base_name}_{title.replace(' ', '_').lower()}.png")
    final.save(png_path)

    
    export_data = []
    for room_name, poly, cx, cy, rw, rh, idx, total in room_polys:
        
        clean_poly = [[int(pt[0]), int(pt[1])] for pt in poly]
        export_data.append({
            "room_name": room_name,
            "polygon": clean_poly
        })

   
    json_path = os.path.join(output_dir, f"{base_name}_coords.json")
    with open(json_path, "w") as f:
        json.dump(export_data, f, indent=4)

    return final, room_polys

if __name__ == "__main__":
    import sys
    if len(sys.argv) == 2:
        process_floor_plan(sys.argv[1], "output", "test")