import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { FaSearch, FaSitemap, FaChevronRight, FaUsers, FaArrowLeft, FaHome, FaEdit, FaTimes } from "react-icons/fa";
import Sidebar from "../Sidebar/Sidebar";
import Header from "../Header/Header";
import BackGroundImg from "../../assets/bg.png";
import "./TeamHierarchy.css";

const API_BASE_URL = `http://${window.location.hostname}:7501/api`;
const ROLE_ORDER = ["TLM", "SLM", "FLM", "MR"];

const TeamHierarchy = () => {
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [expandedUserIds, setExpandedUserIds] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const loadAllUsers = async () => {
      setLoading(true);
      setError("");
      try {
        const first = await axios.get(`${API_BASE_URL}/hierarchy/users`, { params: { mrPage: 1, mrLimit: 100, status: "active" } });
        if (!first.data?.success || !Array.isArray(first.data.users)) {
          throw new Error(first.data?.message || "Invalid hierarchy response.");
        }

        const collected = [...first.data.users];
        const pagination = first.data.pagination || {};
        const totalPages = Math.max(1, Number(pagination.totalMRPages) || 1);

        for (let page = 2; page <= totalPages; page += 1) {
          const response = await axios.get(`${API_BASE_URL}/hierarchy/users`, {
            params: { mrPage: page, mrLimit: 100, status: "active" },
          });
          if (!response.data?.success || !Array.isArray(response.data.users)) {
            throw new Error(response.data?.message || `Could not load hierarchy page ${page}.`);
          }
          collected.push(...response.data.users);
        }

        if (!cancelled) {
          const unique = Array.from(new Map(collected.map((user) => [String(user.id), user])).values());
          setUsers(unique);
        }
      } catch (err) {
        if (!cancelled) setError(err.response?.data?.message || err.message || "Unable to load the reporting hierarchy.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAllUsers();
    return () => { cancelled = true; };
  }, []);

  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return users
      .filter((user) => [user.name, user.userId, user.username, user.role, user.hq].some((value) => String(value || "").toLowerCase().includes(query)))
      .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
      .slice(0, 12);
  }, [search, users]);

  const children = useMemo(() => {
    if (!selected) return [];
    return users
      .filter((user) => String(user.managerId || "") === String(selected.id))
      .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  }, [selected, users]);

  const ancestors = useMemo(() => {
    if (!selected) return [];
    const chain = [];
    const seen = new Set();
    let current = selected;
    while (current && !seen.has(String(current.id))) {
      chain.unshift(current);
      seen.add(String(current.id));
      current = users.find((user) => String(user.id) === String(current.managerId));
    }
    return chain;
  }, [selected, users]);


  const openEdit = (user) => {
    setEditing(user);
    setEditError("");
    setEditForm({ userId: user.userId || user.username || "", name: user.name || "", hq: user.hq || "",
      region: user.region || "", zone: user.zone || "", state: user.state || "", teamName: user.teamName || "",
      businessUnit: user.businessUnit || "", managerId: user.managerId ? String(user.managerId) : "", status: user.status || "Active" });
  };

  const isDescendant = (candidateId, parentId, seen = new Set()) => {
    if (seen.has(String(parentId))) return false;
    seen.add(String(parentId));
    return users.filter((item) => String(item.managerId || "") === String(parentId))
      .some((item) => String(item.id) === String(candidateId) || isDescendant(candidateId, item.id, seen));
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (!editing || savingEdit) return;
    const name = editForm.name.trim();
    const userId = editForm.userId.trim();
    if (!name || !userId || !editForm.hq.trim() || !editForm.zone.trim() ||
      (editing.role !== "TLM" && !editForm.region.trim()) || (editing.role === "MR" && !editForm.teamName.trim())) {
      setEditError("Complete the required ID, name, HQ, zone, region and MR team name fields."); return;
    }
    if (users.some((item) => String(item.id) !== String(editing.id) &&
      String(item.userId || item.username || "").toLowerCase() === userId.toLowerCase())) {
      setEditError("This employee ID is already in use."); return;
    }
    const allowedRoles = ROLE_ORDER.slice(0, ROLE_ORDER.indexOf(editing.role));
    const manager = users.find((item) => String(item.id) === String(editForm.managerId));
    if (editForm.managerId && (!manager || !allowedRoles.includes(manager.role) ||
      String(manager.id) === String(editing.id) || isDescendant(manager.id, editing.id))) {
      setEditError("Select a valid manager above this employee in the hierarchy."); return;
    }
    setSavingEdit(true); setEditError("");
    try {
      const parentId = editing.role === "TLM" ? null : (editForm.managerId || null);
      await axios.put(API_BASE_URL + "/hierarchy/users/" + editing.role + "/" + editing.id, {
        userId, name, hq: editForm.hq.trim(), region: editForm.region.trim(), zone: editForm.zone.trim(),
        state: editForm.state.trim(), teamName: editForm.teamName.trim(), businessUnit: editForm.businessUnit.trim(),
        parentId, parentRole: manager ? manager.role : null,
      });
      if (editForm.status !== editing.status) {
        await axios.patch(API_BASE_URL + "/hierarchy/users/" + editing.role + "/" + editing.id + "/" +
          (editForm.status === "Active" ? "activate" : "deactivate"));
      }
      const first = await axios.get(API_BASE_URL + "/hierarchy/users", { params: { mrPage: 1, mrLimit: 100, status: "active" } });
      if (!first.data?.success || !Array.isArray(first.data.users)) throw new Error(first.data?.message || "Could not refresh hierarchy.");
      const refreshed = [...first.data.users];
      const pages = Math.max(1, Number(first.data.pagination?.totalMRPages) || 1);
      for (let page = 2; page <= pages; page += 1) {
        const response = await axios.get(API_BASE_URL + "/hierarchy/users", { params: { mrPage: page, mrLimit: 100, status: "active" } });
        if (!response.data?.success || !Array.isArray(response.data.users)) throw new Error(response.data?.message || "Could not refresh hierarchy.");
        refreshed.push(...response.data.users);
      }
      const unique = Array.from(new Map(refreshed.map((item) => [String(item.id), item])).values());
      setUsers(unique);
      setSelected(unique.find((item) => String(item.id) === String(editing.id)) || null);
      setEditing(null);
    } catch (err) {
      setEditError(err.response?.data?.message || err.message || "Could not save changes.");
    } finally { setSavingEdit(false); }
  };

  const selectUser = (user) => {
    setSelected(user);
    setSearch("");
  };

  const roleClass = (role) => `th-role th-role-${String(role || "").toLowerCase()}`;

  return (
    <div className="th-page-shell">
      <Sidebar />
      <main className="th-layout-content">
        <div className="th-header"><Header pageName="Team Hierarchy" /></div>
        <div className="th-background" style={{ backgroundImage: `url(${BackGroundImg})` }}>
          <section className="th-page">
            <div className="th-page-title">
              <div>
                <div className="th-eyebrow">ADMINISTRATION / PEOPLE</div>
                <h1>Team Hierarchy</h1>
                <p>Explore reporting relationships from TLM to every member of their team.</p>
              </div>
              <div className="th-total"><FaUsers /><span>{users.length.toLocaleString()} active users loaded</span></div>
            </div>

            <div className="th-search-panel">
              <label htmlFor="th-search">Find a person</label>
              <div className="th-search-wrap">
                <FaSearch />
                <input id="th-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, employee ID, role or HQ..." autoComplete="off" />
                {search && <button type="button" onClick={() => setSearch("")}>Clear</button>}
              </div>
              {search.trim() && (
                <div className="th-search-results">
                  {matches.length ? matches.map((user) => (
                    <button type="button" key={user.id} onClick={() => selectUser(user)}>
                      <span className="th-avatar">{user.name?.charAt(0)?.toUpperCase() || "U"}</span>
                      <span className="th-result-copy"><strong>{user.name}</strong><small>{user.userId || user.username || "No employee ID"} · {user.hq || "HQ not set"}</small></span>
                      <span className={roleClass(user.role)}>{user.role}</span>
                      <FaChevronRight className="th-result-arrow" />
                    </button>
                  )) : <div className="th-no-results">No matching active users found.</div>}
                </div>
              )}
            </div>

            {loading && <div className="th-state"><span className="th-spinner" />Loading the complete reporting hierarchy…</div>}
            {error && <div className="th-error">{error}<button type="button" onClick={() => window.location.reload()}>Retry</button></div>}

            {!loading && !error && !selected && (
              <div className="th-empty">
                <div className="th-empty-icon"><FaSitemap /></div>
                <h2>Start with any person</h2>
                <p>Search for a TLM, SLM, FLM or MR. Select a person to see their direct reports and continue exploring down the hierarchy.</p>
              </div>
            )}

            {!loading && !error && selected && (
              <div className="th-explorer">
                <div className="th-breadcrumbs">
                  <button type="button" onClick={() => setSelected(null)}><FaHome /> Search</button>
                  {ancestors.map((person, index) => (
                    <React.Fragment key={person.id}>
                      <FaChevronRight />
                      <button type="button" className={index === ancestors.length - 1 ? "current" : ""} onClick={() => setSelected(person)}>{person.name}</button>
                    </React.Fragment>
                  ))}
                </div>

                <div className="th-selected-card">
                  <div className="th-selected-avatar">{selected.name?.charAt(0)?.toUpperCase() || "U"}</div>
                  <div className="th-selected-info">
                    <span className={roleClass(selected.role)}>{selected.role}</span>
                    <h2>{selected.name}</h2>
                    <p>{selected.userId || selected.username || "No employee ID"}{selected.hq ? ` · ${selected.hq}` : ""}{selected.region ? ` · ${selected.region}` : ""}</p>
                  </div>
                  <div className="th-report-count"><strong>{children.length}</strong><span>Direct reports</span></div>
                  <button type="button" className="th-edit-button" onClick={() => openEdit(selected)}><FaEdit /> Edit person</button>
                </div>

                <div className="th-children-heading">
                  <div><h3>People reporting to {selected.name}</h3><p>Select anyone below to open their team.</p></div>
                  <span>{children.length} {children.length === 1 ? "person" : "people"}</span>
                </div>

                {children.length ? (
                  <div className="th-people-grid">
                    {children.map((person) => {
                      const reportCount = users.filter((user) => String(user.managerId || "") === String(person.id)).length;
                      return (
                        <div className="th-person-card-wrap" key={person.id}>
                          <div className="th-person-card" role="button" tabIndex={0} onClick={() => selectUser(person)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") selectUser(person); }}>
                            <span className="th-person-avatar">{person.name?.charAt(0)?.toUpperCase() || "U"}</span>
                            <span className="th-person-details"><strong>{person.name}</strong><small>{person.userId || person.username || "No employee ID"}</small><small>{person.hq || "HQ not set"}{person.region ? ` · ${person.region}` : ""}</small></span>
                            <span className="th-person-meta"><span className={roleClass(person.role)}>{person.role}</span><small>{reportCount} {reportCount === 1 ? "report" : "reports"}</small></span>
                            <span className="th-card-actions">
                              <button type="button" className="th-card-edit" onClick={(event) => { event.stopPropagation(); openEdit(person); }} aria-label={"Edit " + person.name}><FaEdit /></button>
                              <button type="button" className="th-card-expand" onClick={(event) => { event.stopPropagation(); setExpandedUserIds((previous) => previous.includes(String(person.id)) ? previous.filter((id) => id !== String(person.id)) : [...previous, String(person.id)]); }} aria-expanded={expandedUserIds.includes(String(person.id))} aria-label={"Show details for " + person.name}><FaChevronRight className={expandedUserIds.includes(String(person.id)) ? "th-chevron-open" : ""} /></button>
                            </span>
                          </div>
                          {expandedUserIds.includes(String(person.id)) && (
                            <div className="th-person-expanded">
                              <div><span>Employee ID</span><strong>{person.userId || person.username || "—"}</strong></div>
                              <div><span>Full name</span><strong>{person.name || "—"}</strong></div>
                              <div><span>Role</span><strong>{person.role || "—"}</strong></div>
                              <div><span>Reporting manager</span><strong>{person.managerName || "Not assigned"}</strong></div>
                              <div><span>Manager role</span><strong>{person.managerRole || "—"}</strong></div>
                              <div><span>Email</span><strong>{person.email || "Not available"}</strong></div>
                              <div><span>Headquarters</span><strong>{person.hq || "—"}</strong></div>
                              <div><span>Region</span><strong>{person.region || "—"}</strong></div>
                              <div><span>Zone</span><strong>{person.zone || "—"}</strong></div>
                              <div><span>State</span><strong>{person.state || "—"}</strong></div>
                              <div><span>Business unit</span><strong>{person.businessUnit || "—"}</strong></div>
                              <div><span>Team name</span><strong>{person.teamName || "—"}</strong></div>
                              <div><span>Account status</span><strong>{person.status || "—"}</strong></div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="th-leaf"><div className="th-leaf-icon"><FaUsers /></div><strong>This person has no direct reports</strong><span>You have reached the bottom of this reporting branch.</span></div>
                )}

                <button type="button" className="th-back-button" onClick={() => setSelected(ancestors.length > 1 ? ancestors[ancestors.length - 2] : null)}>
                  <FaArrowLeft /> {ancestors.length > 1 ? `Back to ${ancestors[ancestors.length - 2].name}` : "Back to search"}
                </button>
              </div>
            )}
          </section>
        </div>

        {editing && (
          <div className="th-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingEdit) setEditing(null); }}>
            <section className="th-edit-modal" role="dialog" aria-modal="true" aria-labelledby="th-edit-title">
              <header className="th-modal-header"><div><h2 id="th-edit-title">Edit {editing.role}</h2><p>Update employee details and reporting manager.</p></div><button type="button" onClick={() => setEditing(null)} disabled={savingEdit} aria-label="Close"><FaTimes /></button></header>
              <form onSubmit={saveEdit}>
                <div className="th-edit-grid">
                  <label>Employee ID<input value={editForm.userId} onChange={(e) => setEditForm({...editForm,userId:e.target.value})} required /></label>
                  <label>Full name<input value={editForm.name} onChange={(e) => setEditForm({...editForm,name:e.target.value})} required /></label>
                  <label>HQ<input value={editForm.hq} onChange={(e) => setEditForm({...editForm,hq:e.target.value})} required /></label>
                  <label>Region<input value={editForm.region} onChange={(e) => setEditForm({...editForm,region:e.target.value})} required={editing.role !== "TLM"} /></label>
                  <label>Zone<input value={editForm.zone} onChange={(e) => setEditForm({...editForm,zone:e.target.value})} required /></label>
                  <label>State<input value={editForm.state} onChange={(e) => setEditForm({...editForm,state:e.target.value})} /></label>
                  {editing.role === "MR" && <label>Team name<input value={editForm.teamName} onChange={(e) => setEditForm({...editForm,teamName:e.target.value})} required /></label>}
                  {editing.role === "MR" && <label>Business unit<input value={editForm.businessUnit} onChange={(e) => setEditForm({...editForm,businessUnit:e.target.value})} /></label>}
                  <label className="th-manager-field">Reporting manager
                    <select value={editForm.managerId} disabled={editing.role === "TLM"} onChange={(e) => setEditForm({...editForm,managerId:e.target.value})}>
                      <option value="">No manager assigned</option>
                      {users.filter((item) => ROLE_ORDER.indexOf(item.role) < ROLE_ORDER.indexOf(editing.role) &&
                        String(item.id) !== String(editing.id) && !isDescendant(item.id, editing.id))
                        .map((item) => <option key={item.id} value={item.id}>{item.name} ({item.role}) — {item.userId || item.username || item.id}</option>)}
                    </select>
                  </label>
                  <label>Account status<select value={editForm.status} onChange={(e) => setEditForm({...editForm,status:e.target.value})}><option>Active</option><option>Inactive</option></select></label>
                </div>
                {editError && <div className="th-edit-error" role="alert">{editError}</div>}
                <footer className="th-modal-footer"><button type="button" onClick={() => setEditing(null)} disabled={savingEdit}>Cancel</button><button type="submit" disabled={savingEdit}>{savingEdit ? "Saving..." : "Save changes"}</button></footer>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

export default TeamHierarchy;
