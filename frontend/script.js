// script.js — Updated: checkbox multi-select + Delete Selected
const API_BASE = 'http://127.0.0.1:8000/api/tasks';

document.addEventListener('DOMContentLoaded', () => {
  const log = (...a) => console.log('[frontend]', ...a);
  const err = (...a) => console.error('[frontend]', ...a);

  function escapeHtml(s){ if (s===null||s===undefined) return ""; return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;"); }
  function parseDeps(str){ if(!str) return []; return String(str).split(',').map(x=>x.trim()).filter(Boolean).map(v=>{const n=Number(v); return Number.isNaN(n)?v:n;}); }
  function isISODateString(s){ return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); }

  function validateTaskObject(obj){
    const errs = [];
    if(!obj || typeof obj !== 'object'){ errs.push('Not an object'); return errs; }
    if(!obj.title || typeof obj.title !== 'string' || !obj.title.trim()) errs.push('title missing or empty');
    if(obj.due_date !== null && obj.due_date !== undefined && obj.due_date !== '' && !isISODateString(String(obj.due_date))) errs.push('due_date must be YYYY-MM-DD or null');
    if(obj.importance === undefined || obj.importance === null || isNaN(Number(obj.importance))) errs.push('importance missing or not a number');
    else if(Number(obj.importance) < 1 || Number(obj.importance) > 10) errs.push('importance must be 1-10');
    if(obj.estimated_hours === undefined || obj.estimated_hours === null || isNaN(Number(obj.estimated_hours))) errs.push('estimated_hours missing or not a number');
    if(obj.dependencies !== undefined && obj.dependencies !== null && !Array.isArray(obj.dependencies)) errs.push('dependencies must be an array (or omitted)');
    return errs;
  }

  function applyStrategy(results = [], strategy = 'smart') {
    const items = (results || []).map(r => ({
      ...r,
      score: Number(r.score ?? 0),
      importance: Number(r.importance ?? 0),
      estimated_hours: Number(r.estimated_hours ?? 0),
      due_ts: r.due_date ? new Date(r.due_date).getTime() : Infinity
    }));
    if (strategy === 'fastest') return items.sort((a,b)=>a.estimated_hours-b.estimated_hours);
    if (strategy === 'impact') return items.sort((a,b)=>b.importance-a.importance);
    if (strategy === 'deadline') return items.sort((a,b)=>a.due_ts-b.due_ts);
    return items.sort((a,b)=>{
      if (b.score !== a.score) return b.score - a.score;
      if (b.importance !== a.importance) return b.importance - a.importance;
      return a.estimated_hours - b.estimated_hours;
    });
  }

  // DOM refs
  const getEl = id => document.getElementById(id);
  const titleEl = getEl('title'), dueDateEl = getEl('due_date'), importanceEl = getEl('importance'),
        estimatedEl = getEl('estimated_hours'), depsEl = getEl('dependencies'),
        addBtn = getEl('addTaskLocal'), clearBtn = getEl('clearForm'),
        localContainer = getEl('localTasksContainer'), bulkArea = getEl('bulkJson'),
        pasteBtn = getEl('pasteToLocal'), validateBtn = getEl('validateJson'),
        analyzeBtn = getEl('analyzeBtn'), suggestBtn = getEl('suggestBtnTop'),
        strategyEl = getEl('strategy'), resultsContainer = getEl('resultsContainer'),
        resultsStatus = getEl('resultsStatus');

  if (!localContainer || !resultsContainer) { err('Missing required UI containers'); return; }

  // Insert a Delete Selected button above the localContainer if not present
  let deleteSelectedBtn = getEl('deleteSelectedBtn');
  if (!deleteSelectedBtn) {
    deleteSelectedBtn = document.createElement('button');
    deleteSelectedBtn.id = 'deleteSelectedBtn';
    deleteSelectedBtn.textContent = 'Delete selected';
    deleteSelectedBtn.className = 'btn-warn';
    // try to insert into UI: place before localContainer
    localContainer.parentNode.insertBefore(deleteSelectedBtn, localContainer);
    // small spacing
    deleteSelectedBtn.style.marginBottom = '8px';
  }

  // load tasks from server and render
  async function loadTasks() {
    localContainer.innerHTML = 'Loading tasks from server...';
    try {
      const resp = await fetch(`${API_BASE}/list/`);
      if (!resp.ok) { const t=await resp.text().catch(()=>'<no body>'); throw new Error(`${resp.status}: ${t}`); }
      const json = await resp.json();
      const tasks = Array.isArray(json.tasks) ? json.tasks : (Array.isArray(json) ? json : []);
      renderTaskList(tasks);
    } catch (e) {
      err('loadTasks failed', e);
      localContainer.innerHTML = '<div class="empty">Failed to load tasks from server</div>';
    }
  }

  // render server task list with checkboxes (and no "view")
  function renderTaskList(tasks = []) {
    localContainer.innerHTML = '';
    if (!tasks.length) { localContainer.innerHTML = '<div class="empty">No tasks yet — add one or paste JSON</div>'; return; }

    // header with select-all checkbox
    const headerRow = document.createElement('div');
    headerRow.style.display = 'flex';
    headerRow.style.justifyContent = 'space-between';
    headerRow.style.alignItems = 'center';
    headerRow.style.marginBottom = '8px';
    headerRow.innerHTML = `<div style="font-weight:700">Server tasks (${tasks.length})</div>`;
    const selectAllWrapper = document.createElement('div');
    selectAllWrapper.style.display = 'flex';
    selectAllWrapper.style.alignItems = 'center';
    selectAllWrapper.style.gap = '8px';
    const selectAllLabel = document.createElement('label');
    selectAllLabel.style.cursor = 'pointer';
    selectAllLabel.innerHTML = `<input type="checkbox" id="selectAllTasks" /> Select all`;
    selectAllWrapper.appendChild(selectAllLabel);
    headerRow.appendChild(selectAllWrapper);
    localContainer.appendChild(headerRow);

    tasks.forEach(t => {
      const el = document.createElement('div');
      el.className = 'local-item';
      el.style.display = 'flex';
      el.style.justifyContent = 'space-between';
      el.style.alignItems = 'center';
      el.style.columnGap = '12px';
      const due = t.due_date || 'No due';
      el.innerHTML = `
        <div style="display:flex;gap:10px;align-items:center;flex:1">
          <input type="checkbox" class="task-checkbox" data-id="${t.id}" />
          <div>
            <div style="font-weight:700">${escapeHtml(t.title)}</div>
            <div class="meta">${escapeHtml(due)} • Imp ${escapeHtml(String(t.importance))} • ${escapeHtml(String(t.estimated_hours))}h</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn-ghost del" data-id="${t.id}">Delete</button>
        </div>
      `;
      localContainer.appendChild(el);
    });

    // wire select-all checkbox
    const selectAll = document.getElementById('selectAllTasks');
    selectAll && selectAll.addEventListener('change', (e) => {
      const checked = !!e.target.checked;
      localContainer.querySelectorAll('.task-checkbox').forEach(cb => cb.checked = checked);
    });

    // individual delete buttons (single delete)
    localContainer.querySelectorAll('.del').forEach(btn => {
      btn.addEventListener('click', async (ev) => {
        const id = ev.currentTarget.dataset.id;
        if (!confirm(`Delete task ${id}?`)) return;
        try {
          // prefer bulk-delete endpoint (if present) but use per-id DELETE for compatibility
          const resp = await fetch(`${API_BASE}/delete/${id}/`, { method: 'DELETE' });
          if (!resp.ok) { const t = await resp.text().catch(()=>'<no body>'); throw new Error(`${resp.status}: ${t}`); }
          alert('Deleted.');
          await loadTasks();
        } catch (e) {
          err('delete single failed', e);
          alert('Delete failed: ' + (e.message || e));
        }
      });
    });
  }

  // Delete selected handler: collects checked ids and deletes them (bulk endpoint if available)
  deleteSelectedBtn.addEventListener('click', async () => {
    const checkedBoxes = Array.from(localContainer.querySelectorAll('.task-checkbox')).filter(cb => cb.checked);
    if (!checkedBoxes.length) return alert('Select tasks to delete first.');
    const ids = checkedBoxes.map(cb => cb.dataset.id);
    if (!confirm(`Delete ${ids.length} selected tasks?`)) return;

    deleteSelectedBtn.disabled = true;
    deleteSelectedBtn.textContent = 'Deleting...';

    try {
      // Try bulk endpoint first
      let usedBulk = false;
      try {
        const resp = await fetch(`${API_BASE}/delete_bulk/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids })
        });
        if (resp.ok) {
          usedBulk = true;
          const j = await resp.json().catch(()=>null);
          alert(`Deleted ${ids.length} tasks (bulk).`);
        } else {
          // server did not accept bulk; fallback to per-id deletes
          const bodyStr = await resp.text().catch(()=>'<no body>');
          console.warn('bulk delete endpoint failed, falling back to per-id deletes:', resp.status, bodyStr);
        }
      } catch (bulkErr) {
        console.warn('bulk delete request failed; falling back to per-id', bulkErr);
      }

      if (!usedBulk) {
        // per-id deletes (parallel)
        const deletes = ids.map(id => fetch(`${API_BASE}/delete/${id}/`, { method: 'DELETE' }).then(async r => {
          if (!r.ok) {
            const txt = await r.text().catch(()=>'<no body>');
            throw new Error(`${id} => ${r.status}: ${txt}`);
          }
          return id;
        }));
        const results = await Promise.allSettled(deletes);
        const success = results.filter(r=>r.status==='fulfilled').length;
        const failed = results.filter(r=>r.status==='rejected');
        if (failed.length) {
          console.warn('Some deletes failed', failed);
          alert(`Deleted ${success} tasks, ${failed.length} failed. See console for details.`);
        } else {
          alert(`Deleted ${success} tasks.`);
        }
      }

      await loadTasks();
    } catch (e) {
      err('deleteSelected failed', e);
      alert('Delete failed: ' + (e.message || e));
    } finally {
      deleteSelectedBtn.disabled = false;
      deleteSelectedBtn.textContent = 'Delete selected';
    }
  });

  // ---------- Keep existing features: add, bulk parse+upload, validate, analyze, suggest ----------
  // Minimal implementations re-used from previous merged code — only included what's necessary to integrate with new list UI

  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      const title = titleEl ? titleEl.value.trim() : '';
      if (!title) { alert('Title required'); return; }
      const newTask = {
        title,
        due_date: (dueDateEl && dueDateEl.value) ? dueDateEl.value : null,
        importance: Number(importanceEl ? importanceEl.value : 5),
        estimated_hours: Number(estimatedEl ? estimatedEl.value : 1),
        dependencies: parseDeps(depsEl ? depsEl.value : '')
      };
      addBtn.disabled = true;
      try {
        const resp = await fetch(`${API_BASE}/create/`, { method: 'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(newTask) });
        if (!resp.ok) { const t=await resp.text().catch(()=>'<no body>'); throw new Error(`${resp.status}: ${t}`); }
        alert('Saved.');
        if (titleEl) titleEl.value = '';
        if (dueDateEl) dueDateEl.value = '';
        if (depsEl) depsEl.value = '';
        await loadTasks();
      } catch (e) {
        err('add failed', e);
        alert('Save failed: ' + (e.message || e));
      } finally { addBtn.disabled = false; }
    });
  }

  // Bulk -> parse & auto-upload valid
  if (pasteBtn) {
    pasteBtn.addEventListener('click', async () => {
      const raw = (bulkArea ? bulkArea.value : '') || '';
      if (!raw.trim()) { alert('Paste JSON first'); return; }
      let arr;
      try { arr = JSON.parse(raw); } catch (e) { alert('Invalid JSON: ' + e.message); localContainer.innerHTML = `<div class="empty">Invalid JSON: ${escapeHtml(e.message)}</div>`; return; }
      if (!Array.isArray(arr)) { alert('Top-level JSON must be an array'); return; }

      // preview and prepare valid payload
      localContainer.innerHTML = '';
      const root = document.createElement('div'); root.innerHTML = `<div style="font-weight:700;margin-bottom:8px">Preview (${arr.length} objects)</div>`;
      const validPayload = [];
      const invalidCount = [];
      arr.forEach((it) => {
        const errs = validateTaskObject(it);
        const card = document.createElement('div'); card.className='local-item';
        card.style.borderLeft = errs.length ? '4px solid #ff9a9a' : '4px solid #9af7c7';
        card.innerHTML = `
          <div style="flex:1">
            <div style="font-weight:700">${escapeHtml(it.title ?? '(no title)')}</div>
            <div class="meta">${escapeHtml(String(it.due_date ?? '—'))} • Imp ${escapeHtml(String(it.importance ?? '—'))} • ${escapeHtml(String(it.estimated_hours ?? '—'))}h</div>
            ${errs.length ? `<div style="color:#ffd2d2;margin-top:6px"><strong>Errors:</strong> ${errs.map(e=>escapeHtml(e)).join('; ')}</div>` : `<div style="color:#9fdccf;margin-top:6px">Valid</div>`}
          </div>
        `;
        root.appendChild(card);
        if (!errs.length) {
          validPayload.push({
            title: it.title,
            due_date: it.due_date ?? null,
            importance: Number(it.importance),
            estimated_hours: Number(it.estimated_hours),
            dependencies: Array.isArray(it.dependencies) ? it.dependencies : (it.dependencies ? [it.dependencies] : [])
          });
        } else invalidCount.push(it);
      });
      localContainer.appendChild(root);

      if (validPayload.length) {
        if (!confirm(`Parsed ${arr.length} items: ${validPayload.length} valid, ${invalidCount.length} invalid.\nUpload valid items now?`)) return;
        try {
          const resp = await fetch(`${API_BASE}/create/`, { method: 'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(validPayload) });
          if (!resp.ok) { const t = await resp.text().catch(()=>'<no body>'); throw new Error(`${resp.status}: ${t}`); }
          alert('Uploaded valid tasks.');
          await loadTasks();
        } catch (e) {
          err('bulk upload failed', e);
          alert('Upload failed: ' + (e.message || e));
        }
      } else {
        alert(`No valid items to upload (${arr.length} parsed, 0 valid).`);
      }
    });
  }

  if (validateBtn) {
    validateBtn.addEventListener('click', () => {
      const raw = (bulkArea ? bulkArea.value : '') || '';
      if (!raw.trim()) return alert('Paste JSON first.');
      try { JSON.parse(raw); alert('JSON valid'); } catch (e) { alert('Invalid JSON: ' + e.message); }
    });
  }

  // analyze (defensive)
  if (analyzeBtn) {
    analyzeBtn.addEventListener('click', async () => {
      resultsContainer.innerHTML = ''; if (resultsStatus) resultsStatus.textContent = 'Analyzing...'; analyzeBtn.disabled = true;
      try {
        let resp = await fetch(`${API_BASE}/analyze/`, { method: 'GET' });
        if (!resp.ok) {
          const listResp = await fetch(`${API_BASE}/list/`);
          if (!listResp.ok) throw new Error('Failed to fetch list');
          const listJson = await listResp.json();
          const tasksToSend = Array.isArray(listJson.tasks) ? listJson.tasks : [];
          resp = await fetch(`${API_BASE}/analyze/`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(tasksToSend) });
          if (!resp.ok) { const t = await resp.text().catch(()=>'<no body>'); throw new Error(`Analyze POST failed: ${resp.status} ${t}`); }
        }
        const json = await resp.json().catch(async ()=>{ const r = await resp.text().catch(()=>'<no body>'); throw new Error('Invalid JSON: '+r); });
        let results = [];
        if (Array.isArray(json)) results = json; else if (Array.isArray(json.results)) results = json.results; else if (Array.isArray(json.top)) results = json.top; else if (Array.isArray(json.items)) results = json.items; else throw new Error('Unexpected analyze response');
        const strategy = (strategyEl && strategyEl.value) ? strategyEl.value : 'smart';
        results = applyStrategy(results, strategy);
        // renderResults uses resultsContainer
        resultsContainer.innerHTML = '';
        results.forEach(t => {
          const card = document.createElement('div'); card.className='card';
          const score = Number(t.score ?? 0);
          let badge = 'badge-low'; if (score >= 80) badge='badge-high'; else if (score >= 30) badge='badge-med';
          card.innerHTML = `
            <div class="task-card">
              <div>
                <div class="task-title">${escapeHtml(t.title || 'Untitled')}</div>
                <div class="task-sub">${escapeHtml(t.due_date || '—')} • Imp ${escapeHtml(String(t.importance||'—'))} • ${escapeHtml(String(t.estimated_hours||'—'))}h</div>
              </div>
              <div class="badge ${badge}">${Number(score).toFixed(1)}</div>
            </div>
            <div class="explain">${escapeHtml(t.explanation || '')}</div>
          `;
          resultsContainer.appendChild(card);
        });
        if (resultsStatus) resultsStatus.textContent = `Showing ${results.length} tasks`;
      } catch (e) {
        err('analyze error', e);
        alert('Analysis failed: ' + (e.message || e));
        if (resultsStatus) resultsStatus.textContent = 'Analysis failed';
      } finally { analyzeBtn.disabled = false; }
    });
  }

  // suggest
  if (suggestBtn) {
    suggestBtn.addEventListener('click', async () => {
      resultsContainer.innerHTML = ''; if (resultsStatus) resultsStatus.textContent = 'Fetching suggestions...';
      try {
        const resp = await fetch(`${API_BASE}/suggest/`);
        if (!resp.ok) throw new Error(`Status ${resp.status}`);
        const json = await resp.json();
        const top = Array.isArray(json.top) ? json.top : (Array.isArray(json.results) ? json.results : []);
        resultsContainer.innerHTML = '';
        top.forEach(t => {
          const card = document.createElement('div'); card.className='card';
          const score = Number(t.score ?? 0);
          let badge = 'badge-low'; if (score >= 80) badge='badge-high'; else if (score >= 30) badge='badge-med';
          card.innerHTML = `
            <div class="task-card">
              <div>
                <div class="task-title">${escapeHtml(t.title || 'Untitled')}</div>
                <div class="task-sub">${escapeHtml(t.due_date || '—')} • Imp ${escapeHtml(String(t.importance||'—'))} • ${escapeHtml(String(t.estimated_hours||'—'))}h</div>
              </div>
              <div class="badge ${badge}">${Number(score).toFixed(1)}</div>
            </div>
            <div class="explain">${escapeHtml(t.explanation || '')}</div>
          `;
          resultsContainer.appendChild(card);
        });
        if (resultsStatus) resultsStatus.textContent = `Top ${top.length} suggestions`;
      } catch (e) {
        err('suggest error', e);
        alert('Suggest failed: ' + (e.message || e));
        if (resultsStatus) resultsStatus.textContent = 'Suggest failed';
      }
    });
  }

  // initialize
  loadTasks();
  log('script initialized');
});
