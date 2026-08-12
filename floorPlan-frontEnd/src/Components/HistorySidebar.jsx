import React, { useState, useEffect } from "react";
import { deleteMyAccount, submitAppReview, deleteFloorplansBulk, getCurrentUser, joinWaitlist } from "../API/api";
import "./HistorySidebar.css";
import { useAuth } from '../AuthContext';
const PLAN_LIMIT = 10;

const groupByDate = (plans) => {
  const groups = {};
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const fmt = (d) => d.toLocaleDateString();

  plans.forEach((plan) => {
    const planDate = new Date(plan.created_at);
    let label;
    if (fmt(planDate) === fmt(today)) {
      label = "Today";
    } else if (fmt(planDate) === fmt(yesterday)) {
      label = "Yesterday";
    } else {
      label = planDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
    if (!groups[label]) groups[label] = [];
    groups[label].push(plan);
  });
  return groups;
};

const isValidPlan = (plan) => {
  if (!plan || typeof plan !== 'object') return false;
  const id = plan.id;
  if (typeof id !== 'string' || !id) return false;
  return true;
};

const HistorySidebar = ({ history = [], onLoadPlan, onHistoryChange, onNewChat }) => {
  const [open, setOpen] = useState(false);
  const [tooltip, setTooltip] = useState({ visible: false, text: "", x: 0, y: 0 });
  const [expandedGroups, setExpandedGroups] = useState({ "Today": true });
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [joinedWaitlist, setJoinedWaitlist] = useState(false);

  const handleJoinWaitlist = async () => {
    try {
      await joinWaitlist();
      setJoinedWaitlist(true);
    } catch (e) {
      setJoinedWaitlist(true);
    }
  };
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [realUsageCount, setRealUsageCount] = useState(0);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [uiError, setUiError] = useState(null);
  const [uiSuccess, setUiSuccess] = useState(null);
  const usagePercentage = Math.min((realUsageCount / PLAN_LIMIT) * 100, 100);
  const { user, logout } = useAuth(); // 👈 add logout here
  
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const user = await getCurrentUser();
        setUserEmail(user.email || "");
        setUserName(user.full_name || (user.email ? user.email.split('@')[0] : "User"));
        setRealUsageCount(user.generations_used || 0);
        setUserIsAdmin(user.is_admin || false);
      } catch (_) {
        setUserEmail("");
        setUserName("");
        setUserIsAdmin(false);
      }
    };
    fetchUser();
  }, [history.length]);

  useEffect(() => {
    if (uiError || uiSuccess) {
      const timer = setTimeout(() => {
        setUiError(null);
        setUiSuccess(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [uiError, uiSuccess]);

  const toggleSidebar = () => setOpen(!open);
  const toggleGroup = (label) => setExpandedGroups((prev) => ({ ...prev, [label]: !prev[label] }));

  const handleLogout = async (e) => {
  if (e) e.preventDefault();
  await logout(); // 👈 call the AuthContext logout which clears cookies
};
  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      await deleteMyAccount();
      window.location.href = "/login";
    } catch (error) {
      setUiError("Failed to delete account. Please try again.");
      setIsDeleting(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!reviewText.trim()) {
      setUiError("Please write a short review before submitting.");
      return;
    }
    setIsSubmittingReview(true);
    try {
      await submitAppReview(reviewRating, reviewText.slice(0, 1000));
      setUiSuccess("Review submitted! Thank you!");
      setReviewModalOpen(false);
      setReviewText("");
      setReviewRating(5);
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message : "Failed to submit review.";
      setUiError(msg.slice(0, 200));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleMouseEnter = (e, name) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({ visible: true, text: name, x: rect.right + 8, y: rect.top });
  };
  const handleMouseLeave = () => setTooltip({ visible: false, text: "", x: 0, y: 0 });

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === history.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(history.filter(isValidPlan).map((p) => p.id)));
  };

  const cancelDeleteMode = () => {
    setDeleteMode(false);
    setSelectedIds(new Set());
  };

  const handleConfirmDelete = async () => {
    if (selectedIds.size === 0) return;
    setIsDeleting(true);
    const ids = Array.from(selectedIds).slice(0, 50);
    try {
      await deleteFloorplansBulk(ids);
      cancelDeleteMode();
      if (onHistoryChange) onHistoryChange();
    } catch (error) {
      setUiError("Failed to delete plans. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const grouped = groupByDate(history);
  const validHistory = history.filter(isValidPlan);
  const allSelected = selectedIds.size === validHistory.length && validHistory.length > 0;

  return (
    <>
      {(uiError || uiSuccess) && (
        <div style={{
          position: 'fixed',
          top: 12,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          backgroundColor: uiError ? '#ffebee' : '#e8f5e9',
          color: uiError ? '#c62828' : '#2e7d32',
          border: `1px solid ${uiError ? '#ef9a9a' : '#a5d6a7'}`,
          borderRadius: '6px',
          padding: '8px 16px',
          fontSize: '13px',
          fontWeight: 'bold',
          boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
        }}>
          {uiError || uiSuccess}
        </div>
      )}

      {tooltip.visible && !deleteMode && (
        <div className="sidebar-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
          {tooltip.text}
        </div>
      )}

      {reviewModalOpen && (
        <div className="settings-modal-overlay">
          <div className="settings-modal" style={{ maxWidth: "400px" }}>
            <h3 style={{ marginBottom: "10px" }}>Leave a Review</h3>
            <p style={{ fontSize: "13px", color: "#6b7280", marginBottom: "20px" }}>
              Let us know what you think of FloorGen AI. Top reviews are featured on our homepage!
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: "8px", fontSize: "2rem", color: "#fbbf24", cursor: "pointer", marginBottom: "15px" }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <span
                  key={star}
                  onClick={() => setReviewRating(star)}
                  onMouseEnter={(e) => e.target.style.transform = "scale(1.2)"}
                  onMouseLeave={(e) => e.target.style.transform = "scale(1)"}
                >
                  {star <= reviewRating ? '★' : '☆'}
                </span>
              ))}
            </div>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value.slice(0, 1000))}
              placeholder="Tell us about your experience..."
              style={{ width: "100%", height: "100px", padding: "12px", borderRadius: "8px", border: "1px solid #d1d5db", marginBottom: "20px", fontFamily: "inherit", resize: "none" }}
            />
            <div className="settings-modal-actions">
              <button className="btn-cancel" onClick={() => setReviewModalOpen(false)} disabled={isSubmittingReview}>Cancel</button>
              <button
                onClick={handleSubmitReview}
                disabled={isSubmittingReview}
                style={{ background: "#2563eb", color: "white", padding: "8px 16px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "600" }}
              >
                {isSubmittingReview ? "Submitting..." : "Submit Review"}
              </button>
            </div>
          </div>
        </div>
      )}

      {settingsModalOpen && (
        <div className="settings-modal-overlay">
          <div className="settings-modal">
            <h3>Delete Account</h3>
            <p>Are you sure you want to delete your account? This action cannot be undone and you will lose all {validHistory.length} of your saved floorplans.</p>
            <div className="settings-modal-actions">
              <button className="btn-cancel" onClick={() => setSettingsModalOpen(false)}>Cancel</button>
              <button className="btn-delete" onClick={handleDeleteAccount} disabled={isDeleting}>
                {isDeleting ? "Deleting..." : "Yes, Delete Account"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`sidebar ${open ? "open" : ""}`} style={{ borderRight: "2.5px solid #000" }}>
        <button className="toggle-btn" onClick={toggleSidebar}>
          <i className={`fa-solid ${open ? "fa-arrow-left" : "fa-bars"}`}></i>
        </button>

        <div className="sidebar-content">
          <button className="new-plan-btn" onClick={() => { if (onNewChat) onNewChat(); if (window.innerWidth < 768) toggleSidebar(); }}>
            <i className="fa-solid fa-plus"></i> New Floorplan
          </button>

          <div className="sidebar-header-row">
            <h2 className="sidebar-title" style={{ borderBottom: "none", marginBottom: 0, paddingBottom: 0, fontSize: "1.3rem" }}>Saved Plans</h2>
            {!deleteMode ? (
              <button onClick={() => setDeleteMode(true)} title="Select to delete" className="sidebar-edit-btn">
                <i className="fa-regular fa-trash-can"></i> Edit
              </button>
            ) : (
              <button onClick={cancelDeleteMode} className="sidebar-cancel-btn">Cancel</button>
            )}
          </div>

          <div className="sidebar-divider" />

          {deleteMode && (
            <div className="delete-action-bar">
              <label className="select-all-label">
                <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="custom-checkbox"/>
                {allSelected ? "Deselect" : "Select all"}
              </label>
              <button
                onClick={handleConfirmDelete}
                disabled={selectedIds.size === 0 || isDeleting}
                className={`confirm-delete-btn ${selectedIds.size > 0 ? "active" : "disabled"}`}
              >
                <i className={`fa-solid ${isDeleting ? "fa-spinner fa-spin" : "fa-trash"}`}></i>
                {isDeleting ? "..." : `Delete${selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}`}
              </button>
            </div>
          )}

          <ul className="chat-list" style={{ listStyle: "none", padding: 0 }}>
            {validHistory.length === 0 ? (
              <li style={{ color: "rgba(255,255,255,0.5)", fontSize: "13px", padding: "10px" }}>No saved plans yet.</li>
            ) : (
              Object.entries(grouped).map(([dateLabel, plans]) => {
                const isExpanded = !!expandedGroups[dateLabel];
                return (
                  <li key={dateLabel} style={{ marginBottom: "4px" }}>
                    <div onClick={() => toggleGroup(dateLabel)} className={`date-group-header ${isExpanded ? "expanded" : ""}`}>
                      <div className="date-group-title">
                        <i className="fa-regular fa-calendar" style={{ fontSize: "11px", opacity: 0.6 }}></i>
                        <span className="date-group-text" style={{ color: isExpanded ? "white" : "rgba(255,255,255,0.55)" }}>{dateLabel}</span>
                        <span className="date-group-badge">{plans.filter(isValidPlan).length}</span>
                      </div>
                      <i className={`fa-solid fa-chevron-${isExpanded ? "up" : "down"}`} style={{ fontSize: "10px", opacity: 0.5 }}></i>
                    </div>

                    {isExpanded && (
                      <ul className="plan-list-inner">
                        {plans.filter(isValidPlan).map((plan) => {
                          const isSelected = selectedIds.has(plan.id);
                          const planNameDisplay = String(plan.name || plan.plan_name || plan.title || "Untitled Plan").slice(0, 60);

                          return (
                            <li
                              key={plan.id}
                              className={`plan-item ${isSelected ? "selected" : ""}`}
                              onClick={() => {
                                if (deleteMode) {
                                  toggleSelect(plan.id);
                                } else {
                                  onLoadPlan(plan.layout_data, plan.images);
                                  setOpen(false);
                                }
                              }}
                              onMouseEnter={(e) => !deleteMode && handleMouseEnter(e, planNameDisplay)}
                              onMouseLeave={handleMouseLeave}
                            >
                              {deleteMode && (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelect(plan.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="custom-checkbox"
                                />
                              )}
                              {!deleteMode && <i className="fa-regular fa-file-lines" style={{ opacity: 0.6, flexShrink: 0, fontSize: "11px" }}></i>}

                              <span className={`plan-item-text ${isSelected ? "strikethrough" : ""}`}>
                                {planNameDisplay}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })
            )}
          </ul>

          <div className="sidebar-bottom-section">
            <div className="usage-meter-box">
              <div className="usage-meter-header">{userIsAdmin ? "Admin Mode" : "Want more floorplans?"}</div>
              <div className="usage-meter-text">
                {userIsAdmin ? "Unlimited Generations" : `${realUsageCount} / ${PLAN_LIMIT} Free plans used`}
              </div>
              {!userIsAdmin && (
                <div className="progress-bar-bg">
                  <div
                    className="progress-bar-fill"
                    style={{
                      width: `${usagePercentage}%`,
                      backgroundColor: realUsageCount >= PLAN_LIMIT ? "#ef4444" : "#3b82f6"
                    }}
                  ></div>
                </div>
              )}
              {!userIsAdmin && (
                joinedWaitlist ? (
                  <div style={{marginTop: '10px', fontSize: '14px', color: '#4ade80', textAlign: 'center'}}>
                    <i className="fa-solid fa-check"></i> Thanks for joining!
                  </div>
                ) : (
                  <button className="upgrade-btn" onClick={handleJoinWaitlist}>
                    <i className="fa-solid fa-envelope" style={{marginRight: "4px"}}></i> Join Waitlist
                  </button>
                )
              )}
            </div>

            <div className="user-profile-wrapper">
              {userMenuOpen && (
                <div className="user-popup-menu">
                  <button className="popup-item" onClick={() => { setReviewModalOpen(true); setUserMenuOpen(false); }}>
                    <i className="fa-solid fa-star"></i> Leave a Review
                  </button>
                  <div className="popup-divider"></div>
                  <button className="popup-item" onClick={() => { setSettingsModalOpen(true); setUserMenuOpen(false); }}>
                    <i className="fa-solid fa-gear"></i> Delete Account
                  </button>
                  <div className="popup-divider"></div>
                  <button className="popup-item danger" onClick={handleLogout}>
                    <i className="fa-solid fa-arrow-right-from-bracket"></i> Sign out
                  </button>
                </div>
              )}

              <button className="user-profile-toggle" onClick={() => setUserMenuOpen(!userMenuOpen)}>
                <div className="user-info-left">
                  <div className="user-avatar">
                    {userName ? userName.charAt(0).toUpperCase() : (userEmail ? userEmail.charAt(0).toUpperCase() : "U")}
                  </div>
                  <div style={{ textAlign: "left", lineHeight: "1.3" }}>
                    <div style={{ fontSize: "13px", fontWeight: "600", maxWidth: "130px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {userName || (userEmail ? userEmail.split("@")[0] : "User")}
                    </div>
                    <div style={{ fontSize: "11px", opacity: 0.6, maxWidth: "130px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {userEmail || "No email available"}
                    </div>
                  </div>
                </div>
                <i className={`fa-solid fa-chevron-${userMenuOpen ? "down" : "up"}`} style={{ fontSize: "12px", opacity: 0.7 }}></i>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className={`overlay ${open ? "open" : ""}`} onClick={() => { toggleSidebar(); setUserMenuOpen(false); }}></div>
    </>
  );
};

export default HistorySidebar;