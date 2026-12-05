/* Quick Calendar — event editing form (shared by the in-page panel and the popup) */
(function (root) {
  'use strict';

  const ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3" y="5" width="18" height="16" rx="3" fill="#fff" stroke="#1a73e8" stroke-width="2"/>' +
    '<path d="M3 9.5h18" stroke="#1a73e8" stroke-width="2"/>' +
    '<path d="M8 3v4M16 3v4M12 12.5v5.5M9.25 15.25h5.5" stroke="#1a73e8" stroke-width="2" stroke-linecap="round"/></svg>';

  const CSS = `
  [hidden]{display:none !important}
  .vc-form{box-sizing:border-box;width:330px;font:13px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#202124;background:#fff;border-radius:12px;padding:12px 14px 14px;display:flex;flex-direction:column;gap:8px;text-align:left}
  .vc-form *{box-sizing:border-box;font:inherit;letter-spacing:normal}
  .vc-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px;color:#1a73e8}
  .vc-head svg{flex:none}
  .vc-head .vc-t{flex:1}
  .vc-x{border:0;background:transparent;font-size:20px !important;line-height:1;cursor:pointer;color:#5f6368;padding:0 6px 2px;border-radius:6px}
  .vc-x:hover{background:#f1f3f4}
  .vc-form label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#5f6368;margin:0}
  .vc-form input:not([type=checkbox]),.vc-form textarea{width:100%;border:1px solid #dadce0;border-radius:8px;padding:6px 8px;color:#202124;background:#fff;outline:none;margin:0;height:auto}
  .vc-form input:focus,.vc-form textarea:focus{border-color:#1a73e8;box-shadow:0 0 0 2px rgba(26,115,232,.15)}
  .vc-form textarea{resize:vertical;min-height:54px;max-height:160px}
  .vc-row{display:flex;gap:8px;align-items:flex-end}
  .vc-row>label{flex:1;min-width:0}
  .vc-form label.vc-chk{flex:none;flex-direction:row;align-items:center;gap:6px;padding-bottom:7px;color:#202124;cursor:pointer;white-space:nowrap}
  .vc-warn{background:#fef7e0;color:#7a5900;border-radius:8px;padding:6px 8px;font-size:12px}
  .vc-status{border-radius:8px;padding:6px 8px;font-size:12px;display:flex;align-items:center;gap:6px}
  .vc-status.loading{background:#f3e8fd;color:#6a1b9a}
  .vc-status.ok{background:#e6f4ea;color:#137333}
  .vc-status.error{background:#fce8e6;color:#a50e0e}
  .vc-spin{width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:vc-rot .7s linear infinite;flex:none}
  @keyframes vc-rot{to{transform:rotate(360deg)}}
  .vc-form .vc-ai{animation:vc-glow 1.6s ease-out}
  @keyframes vc-glow{from{background:#f3e8fd;border-color:#a142f4}to{background:#fff}}
  .vc-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}
  .vc-actions button{border:0;border-radius:18px;padding:7px 14px;cursor:pointer;font-weight:500}
  .vc-cancel{background:transparent;color:#1a73e8}
  .vc-cancel:hover{background:#e8f0fe}
  .vc-ok{background:#1a73e8;color:#fff}
  .vc-ok:hover{background:#1765cc}
  `;

  const TEMPLATE = `
    <div class="vc-head">${ICON}<span class="vc-t">Add to Google Calendar</span><button type="button" class="vc-x" title="Close (Esc)">×</button></div>
    <div class="vc-status" hidden></div>
    <div class="vc-warn" hidden></div>
    <label>Title<input name="title" autocomplete="off"></label>
    <div class="vc-row">
      <label>Date<input type="date" name="date"></label>
      <label class="vc-chk"><input type="checkbox" name="allDay"> All day</label>
    </div>
    <div class="vc-row vc-times">
      <label>Start<input type="time" name="start"></label>
      <label>End<input type="time" name="end"></label>
    </div>
    <label>Location<input name="location" autocomplete="off"></label>
    <label>Description<textarea name="details" rows="3"></textarea></label>
    <div class="vc-actions">
      <button type="button" class="vc-cancel">Cancel</button>
      <button type="submit" class="vc-ok">Add to calendar</button>
    </div>`;

  function createForm(container, opts = {}) {
    const form = document.createElement('form');
    form.className = 'vc-form';
    form.noValidate = true;
    form.innerHTML = TEMPLATE; // static template; user data is only ever set via .value
    container.appendChild(form);

    const $ = (n) => form.elements.namedItem(n);
    const warn = form.querySelector('.vc-warn');
    const times = form.querySelector('.vc-times');
    const xBtn = form.querySelector('.vc-x');
    const cancel = () => opts.onCancel && opts.onCancel();
    if (opts.hideClose) xBtn.hidden = true;

    const status = form.querySelector('.vc-status');
    const dirty = new Set(); // fields the user has edited → AI will not overwrite them
    form.addEventListener('input', (e) => e.target.name && dirty.add(e.target.name));
    form.addEventListener('change', (e) => e.target.name && dirty.add(e.target.name));

    const setStatus = (msg, kind) => {
      status.className = 'vc-status ' + (kind || '');
      status.textContent = '';
      if (kind === 'loading') {
        const sp = document.createElement('span');
        sp.className = 'vc-spin';
        status.appendChild(sp);
      }
      status.appendChild(document.createTextNode(msg || ''));
      status.hidden = !msg;
    };

    const showWarn = (msg) => {
      warn.textContent = msg || '';
      warn.hidden = !msg;
    };
    const syncAllDay = () => {
      times.hidden = $('allDay').checked;
      if (!$('allDay').checked && !$('start').value) $('start').value = '09:00';
    };

    $('allDay').addEventListener('change', syncAllDay);
    xBtn.addEventListener('click', cancel);
    form.querySelector('.vc-cancel').addEventListener('click', cancel);
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const ev = {
        title: $('title').value.trim(),
        date: $('date').value,
        allDay: $('allDay').checked,
        start: $('start').value,
        end: $('end').value,
        location: $('location').value.trim(),
        details: $('details').value,
      };
      if (!ev.date) {
        showWarn('Please pick a date.');
        $('date').focus();
        return;
      }
      if (!ev.allDay && !ev.start) ev.allDay = true;
      opts.onSubmit && opts.onSubmit(ev);
    });

    return {
      el: form,
      setStatus,
      isDirty: () => dirty.size > 0,
      submit: () => form.requestSubmit(),
      // Apply AI results, skip fields the user edited, flash the fields that changed.
      update(ev) {
        const set = (name, val) => {
          if (dirty.has(name) || val == null) return;
          const input = $(name);
          if (input.type === 'checkbox') {
            if (input.checked === !!val) return;
            input.checked = !!val;
          } else {
            if (input.value === val) return;
            input.value = val;
          }
          input.classList.remove('vc-ai');
          void input.offsetWidth;
          input.classList.add('vc-ai');
        };
        set('title', ev.title);
        set('date', ev.date);
        if (!dirty.has('allDay') && !dirty.has('start') && !dirty.has('end')) {
          set('allDay', !!ev.allDay);
          set('start', ev.allDay ? '' : ev.start || '');
          set('end', ev.allDay ? '' : ev.end || '');
          times.hidden = $('allDay').checked;
        }
        set('location', ev.location);
        set('details', ev.details);
        if (ev.date) showWarn('');
      },
      fill(ev) {
        dirty.clear();
        setStatus('');
        $('title').value = ev.title || '';
        $('date').value = ev.date || '';
        $('start').value = ev.start || '';
        $('end').value = ev.end || '';
        $('location').value = ev.location || '';
        $('details').value = ev.details || '';
        $('allDay').checked = !!ev.allDay;
        times.hidden = !!ev.allDay;
        const f = ev.found || { date: true, time: true };
        showWarn(
          !f.date && !f.time
            ? 'No date or time found in this text. Please fill it in.'
            : !f.date
            ? 'No specific date found, so it is set to today.'
            : ''
        );
      },
      focus() {
        $('title').focus();
        $('title').select();
      },
    };
  }

  root.VNCalUI = { CSS, ICON, createForm };
})(typeof globalThis !== 'undefined' ? globalThis : this);
