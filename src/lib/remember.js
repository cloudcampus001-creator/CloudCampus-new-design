/* "Remember password": kept on this device only, and only when ticked. */
const KEY = 'cc_remember';
const encode = (v) => btoa(unescape(encodeURIComponent(JSON.stringify(v))));
const decode = (v) => JSON.parse(decodeURIComponent(escape(atob(v))));

export const loadRemembered = () => {
  try { return decode(localStorage.getItem(KEY) || '') || null; } catch { return null; }
};
export const saveRemembered = (value) => {
  try {
    if (value) localStorage.setItem(KEY, encode(value));
    else localStorage.removeItem(KEY);
  } catch { /* private mode */ }
};

/* Sign-out wipes the session but keeps device preferences. */
export const clearDeviceData = () => {
  const keep = [KEY, 'theme', 'appLanguage', 'cc_last_school'];
  const saved = keep.map((k) => [k, localStorage.getItem(k)]);
  localStorage.clear();
  saved.forEach(([k, v]) => { if (v !== null) localStorage.setItem(k, v); });
};
