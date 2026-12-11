import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, ChevronDown, Check, X, RefreshCw } from 'lucide-react';
import marketingApi from '../services/marketingApi';
import { normalizeDisplayAmmCode } from '../utils/marketingAdCopy';

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(text, query) {
  const safeText = String(text || '');
  const tokens = String(query || '')
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/^[@#]/, '').trim())
    .filter((t) => t.length >= 2);

  if (!safeText || tokens.length === 0) return safeText;

  try {
    const pattern = new RegExp(`(${tokens.map(escapeRegex).join('|')})`, 'gi');
    const parts = safeText.split(pattern);
    if (parts.length === 1) return safeText;
    return parts.map((part, idx) =>
      idx % 2 === 1 ? (
        <mark key={idx} className="mkt-smart-select-mark">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  } catch {
    return safeText;
  }
}

function getCustomerSearchScore(customer, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return 1;

  const name = String(customer.name || customer.companyName || '').toLowerCase();
  const owner = String(customer.owner || customer.contactPerson || '').toLowerCase();
  const phoneRaw = String(customer.phone || '').toLowerCase();
  const phoneDigits = phoneRaw.replace(/\D/g, '');
  const username = String(customer.username || '').replace(/^@/, '').toLowerCase();
  const code = String(normalizeDisplayAmmCode(customer.marketingCode) || customer.marketingCode || '').toLowerCase();
  const codeNoHash = code.replace(/^#/, '');
  const category = String(customer.category || '').toLowerCase();
  const city = String(customer.city || '').toLowerCase();
  const email = String(customer.email || '').toLowerCase();

  const haystack = `${name} ${owner} ${phoneRaw} ${phoneDigits} @${username} ${username} ${code} ${codeNoHash} ${category} ${city} ${email}`;
  const tokens = q.split(/\s+/).filter(Boolean);

  for (const tok of tokens) {
    const cleanTok = tok.replace(/^[@#]/, '');
    const tokDigits = tok.replace(/\D/g, '');
    const matched =
      haystack.includes(tok) ||
      (cleanTok && haystack.includes(cleanTok)) ||
      (tokDigits.length >= 4 && phoneDigits.includes(tokDigits));
    if (!matched) return 0;
  }

  let score = 10;
  const cleanFull = q.replace(/^[@#]/, '');
  if (code === q || (codeNoHash && codeNoHash === cleanFull)) score += 120;
  else if (name === q) score += 110;
  else if (name.startsWith(q)) score += 80;
  else if (name.includes(q)) score += 50;

  if (phoneDigits && cleanFull && phoneDigits.endsWith(cleanFull)) score += 60;
  else if (username && username.startsWith(cleanFull)) score += 45;
  else if (codeNoHash && cleanFull && codeNoHash.startsWith(cleanFull)) score += 65;

  if (owner.includes(q)) score += 25;
  if (category.includes(q)) score += 15;
  if (city.includes(q)) score += 15;
  if (Number(customer.availableBalance || 0) > 0) score += 3;

  return score;
}

export default function TargetCustomerSmartSearch({
  customers = [],
  selectedCustomerId = '',
  selectedCustomer = null,
  onSelect,
  onClear,
  placeholder = 'Search & select from all customers...',
  autoOpen = false,
}) {
  const [isOpen, setIsOpen] = useState(Boolean(autoOpen));
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [catalogCustomers, setCatalogCustomers] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [remoteCustomers, setRemoteCustomers] = useState([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const optionRefs = useRef([]);
  const searchSeqRef = useRef(0);

  // Load full unfiltered catalog of ALL customers when mounted so every customer name is selectable
  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    marketingApi
      .getCustomers({ includeAll: 'true', limit: 2000, sortBy: 'name', sortOrder: 'asc' })
      .then((res) => {
        if (active && res?.ok && Array.isArray(res.customers)) {
          setCatalogCustomers(res.customers);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced server-side smart search across ALL customers
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !trimmed) {
      setRemoteCustomers([]);
      setSearchingRemote(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearchingRemote(true);
    const timer = setTimeout(() => {
      marketingApi
        .getCustomers({ q: trimmed, includeAll: 'true', limit: 200, sortBy: 'name', sortOrder: 'asc' })
        .then((res) => {
          if (searchSeqRef.current !== seq) return;
          if (res?.ok && Array.isArray(res.customers)) {
            setRemoteCustomers(res.customers);
          }
        })
        .catch(() => {
          if (searchSeqRef.current !== seq) return;
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setSearchingRemote(false);
          }
        });
    }, 180);

    return () => clearTimeout(timer);
  }, [query, isOpen]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  // Focus search input immediately on open
  useEffect(() => {
    if (isOpen) {
      const id = setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
      return () => clearTimeout(id);
    }
  }, [isOpen]);

  // Merge local + catalog + remote results deduplicated by id
  const mergedCustomers = useMemo(() => {
    const map = new Map();
    const addList = (list) => {
      if (!Array.isArray(list)) return;
      for (const c of list) {
        if (c && c.id && !map.has(String(c.id))) {
          map.set(String(c.id), c);
        }
      }
    };
    if (selectedCustomer && selectedCustomer.id) {
      map.set(String(selectedCustomer.id), selectedCustomer);
    }
    addList(customers);
    addList(catalogCustomers);
    addList(remoteCustomers);
    return Array.from(map.values());
  }, [customers, catalogCustomers, remoteCustomers, selectedCustomer]);

  const resolvedSelected = useMemo(() => {
    if (!selectedCustomerId) return null;
    if (selectedCustomer && String(selectedCustomer.id) === String(selectedCustomerId)) {
      return selectedCustomer;
    }
    return mergedCustomers.find((c) => String(c.id) === String(selectedCustomerId)) || null;
  }, [selectedCustomerId, selectedCustomer, mergedCustomers]);

  const filteredCustomers = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return [...mergedCustomers].sort((a, b) =>
        String(a.name || a.companyName || '').localeCompare(
          String(b.name || b.companyName || ''),
          undefined,
          { sensitivity: 'base' }
        )
      );
    }
    const scored = [];
    for (const c of mergedCustomers) {
      const score = getCustomerSearchScore(c, trimmed);
      if (score > 0) scored.push({ customer: c, score });
    }
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.customer.name || '').localeCompare(String(b.customer.name || ''));
    });
    return scored.map((entry) => entry.customer);
  }, [mergedCustomers, query]);

  // Reset highlight index when list or query changes
  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, isOpen]);

  // Keep keyboard-highlighted option visible inside scroll viewport
  useEffect(() => {
    if (!isOpen) return;
    const node = optionRefs.current[highlightedIdx];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIdx, isOpen]);

  const handleSelectCustomer = (customer) => {
    if (!customer) return;
    onSelect?.(customer);
    setIsOpen(false);
    setQuery('');
  };

  const handleClearSelection = (e) => {
    e.stopPropagation();
    onClear?.();
    setQuery('');
    setIsOpen(true);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredCustomers.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % filteredCustomers.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredCustomers.length > 0) {
        setHighlightedIdx((prev) => (prev - 1 + filteredCustomers.length) % filteredCustomers.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredCustomers[highlightedIdx] || filteredCustomers[0];
      if (target) {
        handleSelectCustomer(target);
      }
      return;
    }
    if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const selectedCode = resolvedSelected
    ? normalizeDisplayAmmCode(resolvedSelected.marketingCode)
    : '';
  const selectedBalance = Number(resolvedSelected?.availableBalance || 0);
  const selectedDaily = Number(resolvedSelected?.dailyAdSpend || 550);

  return (
    <div ref={containerRef} className="mkt-smart-select-root">
      {/* Combobox Trigger */}
      <button
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className={`mkt-smart-select-trigger ${isOpen ? 'open' : ''} ${resolvedSelected ? 'has-value' : ''}`.trim()}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <div className="mkt-smart-select-trigger-main">
          {resolvedSelected ? (
            <>
              <span className="mkt-smart-select-avatar selected">
                {(resolvedSelected.name || 'C').charAt(0).toUpperCase()}
              </span>
              <div className="mkt-smart-select-trigger-text">
                <div className="mkt-smart-select-trigger-title">
                  <span className="mkt-smart-select-name">{resolvedSelected.name}</span>
                  {selectedCode && (
                    <span className="mkt-smart-select-code">{selectedCode}</span>
                  )}
                </div>
                <div className="mkt-smart-select-trigger-meta">
                  <span>{resolvedSelected.category || 'Other'}</span>
                  {resolvedSelected.phone && (
                    <span className="mkt-smart-select-mono">
                      • +91 {String(resolvedSelected.phone).replace(/\D/g, '').slice(-10)}
                    </span>
                  )}
                  <span
                    className={`mkt-smart-select-bal ${
                      selectedBalance >= selectedDaily && selectedBalance > 0 ? 'funded' : 'low'
                    }`}
                  >
                    • Bal: ₹{selectedBalance.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <span className="mkt-smart-select-placeholder">
              <Search size={15} />
              <span>{placeholder}</span>
            </span>
          )}
        </div>

        <div className="mkt-smart-select-trigger-actions">
          {resolvedSelected && (
            <span
              role="button"
              tabIndex={-1}
              className="mkt-smart-select-clear-btn"
              onClick={handleClearSelection}
              title="Clear & search another customer"
              aria-label="Clear selected customer"
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown
            size={16}
            className={`mkt-smart-select-chevron ${isOpen ? 'open' : ''}`.trim()}
          />
        </div>
      </button>

      {/* Dropdown Smart Search Panel */}
      {isOpen && (
        <div className="mkt-smart-select-panel" role="listbox" aria-label="Target Customer Results">
          {/* Search Input Bar */}
          <div className="mkt-smart-select-search-wrap">
            <Search size={15} className="mkt-smart-select-search-icon" />
            <input
              ref={inputRef}
              type="text"
              className="mkt-smart-select-search-input"
              placeholder="Smart search by name, phone, #AMM code, @user, city, category..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              spellCheck={false}
            />
            {searchingRemote || (loadingCatalog && filteredCustomers.length === 0) ? (
              <RefreshCw size={13} className="spin mkt-smart-select-search-spinner" />
            ) : (
              <span className="mkt-smart-select-count">
                {filteredCustomers.length}{' '}
                {query.trim()
                  ? filteredCustomers.length === 1
                    ? 'match'
                    : 'matches'
                  : filteredCustomers.length === 1
                    ? 'customer'
                    : 'customers'}
              </span>
            )}
            {query && (
              <button
                type="button"
                className="mkt-smart-select-input-clear"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Scrollable Options */}
          <div className="mkt-smart-select-list">
            {filteredCustomers.length === 0 ? (
              <div className="mkt-smart-select-empty">
                <div>
                  {loadingCatalog ? (
                    'Loading all customers...'
                  ) : query.trim() ? (
                    <>No customers found for <strong>&ldquo;{query}&rdquo;</strong></>
                  ) : (
                    'No customers available yet.'
                  )}
                </div>
                {query && (
                  <button
                    type="button"
                    className="mkt-smart-select-empty-btn"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              filteredCustomers.map((c, idx) => {
                const isSelected = String(c.id) === String(selectedCustomerId);
                const isHighlighted = idx === highlightedIdx;
                const code = normalizeDisplayAmmCode(c.marketingCode);
                const phoneDigits = String(c.phone || '').replace(/\D/g, '').slice(-10);
                const bal = Number(c.availableBalance || 0);
                const daily = Number(c.dailyAdSpend || 550);
                const isFunded = bal >= daily && bal > 0;
                const isRunning = c.campaignStatus === 'Running';

                return (
                  <div
                    key={c.id}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    role="option"
                    aria-selected={isSelected}
                    className={`mkt-smart-select-option ${isSelected ? 'selected' : ''} ${
                      isHighlighted ? 'highlighted' : ''
                    }`.trim()}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectCustomer(c);
                    }}
                  >
                    <div className="mkt-smart-select-option-left">
                      <span className={`mkt-smart-select-avatar ${isSelected ? 'selected' : ''}`.trim()}>
                        {(c.name || 'C').charAt(0).toUpperCase()}
                      </span>
                      <div className="mkt-smart-select-option-info">
                        <div className="mkt-smart-select-option-title">
                          <span className="mkt-smart-select-name">
                            {renderHighlightedText(c.name || 'Unnamed Business', query)}
                          </span>
                          {code && (
                            <span className="mkt-smart-select-code">{code}</span>
                          )}
                          {isRunning && (
                            <span className="mkt-smart-select-live-pill">LIVE</span>
                          )}
                        </div>
                        <div className="mkt-smart-select-option-meta">
                          {c.owner && c.owner !== c.name && (
                            <span>{renderHighlightedText(c.owner, query)}</span>
                          )}
                          {phoneDigits && (
                            <span className="mkt-smart-select-mono">+91 {phoneDigits}</span>
                          )}
                          <span>{c.category || 'Other'}</span>
                          {c.city && <span>{c.city}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="mkt-smart-select-option-right">
                      <span className={`mkt-smart-select-bal-pill ${isFunded ? 'funded' : 'low'}`}>
                        Bal: ₹{bal.toLocaleString('en-IN')}
                      </span>
                      {isSelected && <Check size={15} className="mkt-smart-select-check" />}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
