import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { FaSearch, FaSitemap, FaChevronRight, FaUsers, FaArrowLeft, FaHome } from "react-icons/fa";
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
                        <button type="button" className="th-person-card" key={person.id} onClick={() => selectUser(person)}>
                          <span className="th-person-avatar">{person.name?.charAt(0)?.toUpperCase() || "U"}</span>
                          <span className="th-person-details"><strong>{person.name}</strong><small>{person.userId || person.username || "No employee ID"}</small><small>{person.hq || "HQ not set"}{person.region ? ` · ${person.region}` : ""}</small></span>
                          <span className="th-person-meta"><span className={roleClass(person.role)}>{person.role}</span><small>{reportCount} {reportCount === 1 ? "report" : "reports"}</small></span>
                          <FaChevronRight className="th-card-arrow" />
                        </button>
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
      </main>
    </div>
  );
};

export default TeamHierarchy;
