/* CONNECT+ — owner-only member approval; load AFTER original inline script. */
(() => {
  'use strict';
  if (!db) return;
  const nav = document.querySelector('.sidebar .nav');
  if (!nav || document.getElementById('connectAdminButton')) return;
  const ownerButton = document.createElement('button');
  ownerButton.id = 'connectAdminButton';
  ownerButton.type = 'button';
  ownerButton.classList.add('hidden');
  ownerButton.setAttribute('aria-label', 'Quản trị thành viên');
  ownerButton.append(el('span', '', '⚙'), document.createTextNode('Quản trị'));
  nav.append(ownerButton);
  let sessionId = null, roleVersion = 0;
  let owner = false;
  function resetRole() {
    owner = false;
    ownerButton.classList.add('hidden');
  }
  async function verifyRole() {
    const v = ++roleVersion;
    const { data, error } = await db.rpc('connect_is_owner');
    if (v !== roleVersion || !sessionId) return;
    owner = !error && data === true;
    ownerButton.classList.toggle('hidden', !owner);
    if (error) console.warn('CONNECT+ admin check:', error.message);
  }
  db.auth.onAuthStateChange((_event, session) => {
    const id = session?.user?.id || null;
    if (id !== sessionId) { sessionId = id; roleVersion++; resetRole(); }
    if (id) setTimeout(() => verifyRole().catch(console.warn), 0);
  });
  ownerButton.addEventListener('click', () => safe(async () => {
    await verifyRole();
    if (!owner || !sessionId) throw Error('Bạn không có quyền quản trị.');
    const current = sessionId;
    const root = modal('⚙ Quản trị thành viên');
    const panel = el('div', 'stack');
    root.append(panel);
    const active = () => owner && sessionId === current && panel.isConnected;
    const heading = el('div','card stack');
    heading.append(el('strong','','Chủ website · CONNECT+'),el('p','muted','Duyệt người bạn biết. Thành viên phải xác nhận email trước. Không hiển thị email hoặc mật khẩu tại đây.'));
    const summary = el('div','muted','Đang tải…');
    const search = el('input'); search.placeholder='Tìm theo tên hoặc UID…'; search.setAttribute('aria-label','Tìm thành viên');
    const select = el('select'); select.setAttribute('aria-label','Lọc trạng thái');
    for (const [val,label] of [['pending','Chờ duyệt'],['approved','Đã duyệt'],['all','Tất cả']]) { const opt=el('option','',label); opt.value=val; select.append(opt); }
    const controls = el('div','row');
    const list = el('div','stack');
    let rows = [], busy = false;
    const reload = btn('↻ Làm mới', () => load(), '');
    controls.append(select,reload); heading.append(summary,search,controls); panel.append(heading,list);
    function render() {
      if (!active()) return;
      const pending = rows.filter(r=>!r.approved);
      summary.textContent = `${pending.length} chờ duyệt · ${pending.filter(r=>r.email_confirmed).length} đã xác nhận email · ${rows.length-pending.length} đã duyệt`;
      const term=search.value.trim().toLocaleLowerCase('vi');
      const visible=rows.filter(r=>(select.value==='all'||(select.value==='approved'?r.approved:!r.approved))&&(`${r.name} ${r.id}`.toLocaleLowerCase('vi').includes(term)));
      list.replaceChildren();
      if (!visible.length) { empty(list,'Không có thành viên phù hợp.'); return; }
      for (const r of visible) {
        const card=el('div','card stack');
        const top=el('div','row between');
        top.append(userline(r,r.approved?'Đã được duyệt':r.email_confirmed?'Chờ duyệt · Email đã xác nhận':'Chờ xác nhận email'));
        const action=btn(r.approved?'Thu hồi quyền':'Duyệt thành viên',async()=>{
          if (!active()||busy) return;
          if (!confirm((r.approved?'Thu hồi quyền tham gia của ':'Duyệt thành viên ')+r.name+'?')) return;
          busy=true; action.disabled=true; reload.disabled=true;
          try {
            await query(db.rpc('connect_admin_set_approval',{member_id:r.id,allow_access:!r.approved}));
            if (!active()) return;
            toast(r.approved?'Đã thu hồi quyền tham gia.':'Đã duyệt thành viên.');
            await load(true);
            safe(refreshAll);
          } finally {busy=false;if(active()){reload.disabled=false;render();}}
        },r.approved?'danger':'primary');
        action.disabled=busy||(!r.approved&&!r.email_confirmed);
        top.append(action); card.append(top);
        const uid=el('small','muted',`UID: ${r.id}`); uid.style.overflowWrap='anywhere';card.append(uid);
        list.append(card);
      }
    }
    async function load(internal=false) {
      if (!active()||(!internal&&busy)) return;
      reload.disabled=true;
      try {
        const data=await query(db.rpc('connect_admin_members'));
        if (!active()) return;
        rows=data||[];render();
      } catch(e) {
        if (active()) {rows=[];list.replaceChildren(el('p','muted',e.message||'Không tải được danh sách.'));}
        throw e;
      } finally {if(active()&&!busy)reload.disabled=false;}
    }
    search.oninput=render;select.onchange=render;
    await load();
  }));
})();
