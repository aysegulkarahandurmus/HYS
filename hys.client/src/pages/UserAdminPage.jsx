import { useEffect, useState } from 'react';
import { apiFetch } from '../apiClient';

const ADMIN_URL = 'https://localhost:7027/api/admin';
const emptyUser = { userName: '', displayName: '', password: '', roleId: '', isActive: true };
const emptyRole = { id: 0, name: '', permissionCodes: [], isSystemAdmin: false };
const emptyGroup = { id: 0, name: '', roleId: '', permissionOverrides: [], users: [], isEveryone: false };

export default function UserAdminPage() {
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [groups, setGroups] = useState([]);
    const [permissionGroups, setPermissionGroups] = useState([]);
    const [userForm, setUserForm] = useState(emptyUser);
    const [roleForm, setRoleForm] = useState(emptyRole);
    const [groupForm, setGroupForm] = useState(emptyGroup);
    const [tab, setTab] = useState('users');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);

    const load = async () => {
        const [userResponse, roleResponse, permissionResponse, groupResponse] = await Promise.all([
            apiFetch(`${ADMIN_URL}/users`), apiFetch(`${ADMIN_URL}/roles`), apiFetch(`${ADMIN_URL}/permissions`), apiFetch(`${ADMIN_URL}/groups`),
        ]);
        const results = await Promise.all([userResponse.json(), roleResponse.json(), permissionResponse.json(), groupResponse.json()]);
        if (!userResponse.ok || !roleResponse.ok || !permissionResponse.ok || !groupResponse.ok) throw new Error('Kullanıcı, rol veya grup bilgileri yüklenemedi.');
        setUsers(results[0]);
        setRoles(results[1]);
        setPermissionGroups(results[2]);
        setGroups(results[3]);
    };

    useEffect(() => {
        const timeoutId = window.setTimeout(() => {
            load().catch((loadError) => setError(loadError.message));
        }, 0);
        return () => window.clearTimeout(timeoutId);
    }, []);

    const saveUser = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${ADMIN_URL}/users${userForm.id ? `/${userForm.id}` : ''}`, {
                method: userForm.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...userForm, roleId: Number(userForm.roleId) }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Kullanıcı kaydedilemedi.');
            setUserForm(emptyUser); setNotice('Kullanıcı kaydedildi.'); await load();
        } catch (saveError) { setError(saveError.message); }
        finally { setBusy(false); }
    };

    const saveRole = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${ADMIN_URL}/roles${roleForm.id ? `/${roleForm.id}` : ''}`, {
                method: roleForm.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(roleForm),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Rol kaydedilemedi.');
            setRoleForm(emptyRole); setNotice('Rol ve izinleri kaydedildi.'); await load();
        } catch (saveError) { setError(saveError.message); }
        finally { setBusy(false); }
    };

    const saveGroup = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${ADMIN_URL}/groups${groupForm.id ? `/${groupForm.id}` : ''}`, {
                method: groupForm.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: groupForm.name,
                    roleId: groupForm.isEveryone || !groupForm.roleId ? null : Number(groupForm.roleId),
                    permissionOverrides: groupForm.permissionOverrides,
                }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Grup ve izinleri kaydedilemedi.');
            setGroupForm(emptyGroup); setNotice('Grup yetkileri kaydedildi.'); await load();
        } catch (saveError) { setError(saveError.message); }
        finally { setBusy(false); }
    };

    const togglePermission = (code) => setRoleForm((current) => ({
        ...current,
        permissionCodes: current.permissionCodes.includes(code)
            ? current.permissionCodes.filter((item) => item !== code)
            : [...current.permissionCodes, code],
    }));

    const setGroupPermission = (permissionCode, value) => setGroupForm((current) => ({
        ...current,
        permissionOverrides: [
            ...current.permissionOverrides.filter((item) => item.permissionCode !== permissionCode),
            ...(value === 'inherit' ? [] : [{ permissionCode, isGranted: value === 'grant' }]),
        ],
    }));

    const groupPermissionValue = (permissionCode) => {
        const permission = groupForm.permissionOverrides.find((item) => item.permissionCode === permissionCode);
        return permission ? permission.isGranted ? 'grant' : 'deny' : 'inherit';
    };

    const inputStyle = { padding: '9px 10px', border: '1px solid #cbd5e1', borderRadius: 6, font: 'inherit', minWidth: 0 };
    const buttonStyle = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', cursor: 'pointer', fontWeight: 600 };

    return (
        <main style={{ maxWidth: 1200, margin: '0 auto', padding: '28px 32px', fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div><h1 style={{ margin: 0, fontSize: 23 }}>Kullanıcı ve Yetki Yönetimi</h1><p style={{ margin: '6px 0 0', color: '#64748b', fontSize: 13 }}>Rollere modül ve işlem izinleri verin; kullanıcıları bir role bağlayın.</p></div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button type="button" onClick={() => setTab('users')} style={{ ...buttonStyle, background: tab === 'users' ? '#dbeafe' : '#fff' }}>Kullanıcılar</button><button type="button" onClick={() => setTab('roles')} style={{ ...buttonStyle, background: tab === 'roles' ? '#dbeafe' : '#fff' }}>Roller ve izinler</button><button type="button" onClick={() => setTab('groups')} style={{ ...buttonStyle, background: tab === 'groups' ? '#dbeafe' : '#fff' }}>Gruplar</button></div>
            </header>
            {error && <div role="alert" style={{ marginTop: 14, padding: 10, borderRadius: 7, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>{error}</div>}
            {notice && <div role="status" style={{ marginTop: 14, padding: 10, borderRadius: 7, background: '#ecfdf5', color: '#166534', fontSize: 13 }}>{notice}</div>}

            {tab === 'users' ? <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 380px)', gap: 20, marginTop: 20, alignItems: 'start' }}>
                <section style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}><thead><tr style={{ background: '#f8fafc', textAlign: 'left' }}>{['Kullanıcı', 'Ad Soyad', 'Rol', 'Gruplar', 'Durum', ''].map((title) => <th key={title} style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>{title}</th>)}</tr></thead><tbody>
                        {users.map((user) => <tr key={user.id} style={{ borderBottom: '1px solid #f1f5f9' }}><td style={{ padding: 10 }}>{user.userName}</td><td style={{ padding: 10 }}>{user.displayName}</td><td style={{ padding: 10 }}>{user.isSystemAdmin ? 'Admin · Tam yetki' : user.roleName}</td><td style={{ padding: 10 }}>{(user.groupNames || []).join(', ') || '—'}</td><td style={{ padding: 10, color: user.isActive ? '#166534' : '#991b1b' }}>{user.isActive ? 'Etkin' : 'Kapalı'}</td><td style={{ padding: 10 }}><button type="button" style={buttonStyle} onClick={() => setUserForm({ id: user.id, userName: user.userName, displayName: user.displayName, password: '', roleId: user.roleId, isActive: user.isActive, isSystemAdmin: user.isSystemAdmin })}>Düzenle</button></td></tr>)}
                        {users.length === 0 && <tr><td colSpan="6" style={{ padding: 20, color: '#64748b', textAlign: 'center' }}>Kullanıcı bulunamadı.</td></tr>}
                    </tbody></table>
                </section>
                <form onSubmit={saveUser} style={{ display: 'grid', gap: 11, padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <strong>{userForm.id ? 'Kullanıcıyı düzenle' : 'Kullanıcı ekle'}</strong>
                    <input required minLength="3" maxLength="60" placeholder="Kullanıcı adı" value={userForm.userName} onChange={(event) => setUserForm({ ...userForm, userName: event.target.value })} style={inputStyle} />
                    <input required maxLength="100" placeholder="Ad Soyad" value={userForm.displayName} onChange={(event) => setUserForm({ ...userForm, displayName: event.target.value })} style={inputStyle} />
                    <input type="password" minLength="10" maxLength="200" required={!userForm.id} placeholder={userForm.id ? 'Parolayı değiştirmek için doldurun' : 'Başlangıç parolası (en az 10 karakter)'} value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} style={inputStyle} />
                    <select required disabled={userForm.isSystemAdmin} value={userForm.roleId} onChange={(event) => setUserForm({ ...userForm, roleId: event.target.value })} style={inputStyle}><option value="">Rol seçin</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.isSystemAdmin ? 'Admin · Tam yetki' : role.name}</option>)}</select>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#334155', fontSize: 13 }}><input type="checkbox" disabled={userForm.isSystemAdmin} checked={userForm.isActive} onChange={(event) => setUserForm({ ...userForm, isActive: event.target.checked })} /> Hesap etkin{userForm.isSystemAdmin && ' · Admin hesabı her zaman etkin kalır'}</label>
                    <div style={{ display: 'flex', gap: 8 }}><button disabled={busy} type="submit" style={{ ...buttonStyle, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>Kaydet</button><button type="button" onClick={() => setUserForm(emptyUser)} style={buttonStyle}>Temizle</button></div>
                </form>
            </div> : tab === 'roles' ? <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr)', gap: 20, marginTop: 20, alignItems: 'start' }}>
                <section style={{ padding: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}><strong>Roller</strong><div style={{ display: 'grid', gap: 7, marginTop: 10 }}>{roles.map((role) => <button type="button" key={role.id} onClick={() => setRoleForm({ ...role, permissionCodes: [...role.permissionCodes] })} style={{ ...buttonStyle, textAlign: 'left', background: roleForm.id === role.id ? '#dbeafe' : '#fff' }}>{role.isSystemAdmin ? '🔒 Admin · Tam yetki' : role.name}</button>)}<button type="button" onClick={() => setRoleForm(emptyRole)} style={{ ...buttonStyle, borderStyle: 'dashed' }}>+ Yeni rol</button></div></section>
                <form onSubmit={saveRole} style={{ padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}><div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}><strong style={{ whiteSpace: 'nowrap' }}>Rol adı</strong><input required disabled={roleForm.isSystemAdmin} maxLength="80" value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} style={{ ...inputStyle, flex: 1 }} /></div>
                    {roleForm.isSystemAdmin && <div style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: '#eff6ff', color: '#1e40af', fontSize: 12 }}>Admin rolü tüm izinlere sahiptir. Bu rol değiştirilemez ve hiçbir izni kaldırılamaz.</div>}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>{permissionGroups.map((group) => <fieldset key={group.group} style={{ minWidth: 0, border: '1px solid #e2e8f0', borderRadius: 7, padding: 10 }}><legend style={{ padding: '0 5px', fontSize: 12, fontWeight: 700, color: '#475569' }}>{group.group}</legend>{group.permissions.map((permission) => <label key={permission.code} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '4px 0', fontSize: 12, color: '#334155' }}><input type="checkbox" disabled={roleForm.isSystemAdmin} checked={roleForm.permissionCodes.includes(permission.code)} onChange={() => togglePermission(permission.code)} />{permission.name}</label>)}</fieldset>)}</div>
                    <button disabled={busy || roleForm.isSystemAdmin} type="submit" style={{ ...buttonStyle, marginTop: 14, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>{roleForm.isSystemAdmin ? 'Değiştirilemeyen Admin rolü' : 'Rol izinlerini kaydet'}</button>
                </form>
            </div> : <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr)', gap: 20, marginTop: 20, alignItems: 'start' }}>
                <section style={{ padding: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <strong>Gruplar</strong>
                    <div style={{ display: 'grid', gap: 7, marginTop: 10 }}>
                        {groups.map((group) => <button type="button" key={group.id} onClick={() => setGroupForm({ ...group, roleId: group.roleId ? String(group.roleId) : '', permissionOverrides: [...group.permissionOverrides] })} style={{ ...buttonStyle, textAlign: 'left', background: groupForm.id === group.id ? '#dbeafe' : '#fff' }}>{group.isEveryone ? '🔒 ' : ''}{group.name} · {group.users?.length ?? group.userIds?.length ?? 0} kullanıcı</button>)}
                        <button type="button" onClick={() => setGroupForm(emptyGroup)} style={{ ...buttonStyle, borderStyle: 'dashed' }}>+ Yeni grup</button>
                    </div>
                </section>
                <form onSubmit={saveGroup} style={{ padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                        <strong style={{ whiteSpace: 'nowrap' }}>Grup adı</strong>
                        <input required maxLength="80" disabled={groupForm.isEveryone} value={groupForm.name} onChange={(event) => setGroupForm({ ...groupForm, name: event.target.value })} style={{ ...inputStyle, flex: 1 }} />
                        <select disabled={groupForm.isEveryone} value={groupForm.roleId} onChange={(event) => setGroupForm({ ...groupForm, roleId: event.target.value })} style={inputStyle}>
                            <option value="">Ek rol yok</option>{roles.filter((role) => !role.isSystemAdmin).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                        </select>
                    </div>
                    {groupForm.isEveryone && <div style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: '#eff6ff', color: '#1e40af', fontSize: 12 }}>Tüm mevcut ve yeni kullanıcılar Everyone grubuna otomatik eklenir. Üyelik ve grup adı sabittir; bu ekrandan gruba izin verip kaldırabilirsiniz.</div>}
                    {!groupForm.isEveryone && groupForm.users?.length > 0 && <div style={{ marginBottom: 12, color: '#64748b', fontSize: 12 }}>Üyeler: {groupForm.users.map((user) => user.displayName || user.userName).join(', ')}</div>}
                    <p style={{ margin: '0 0 10px', color: '#64748b', fontSize: 12 }}>Her izin için devral, ver veya engelle seçin. Engelle seçeneği rol/gruptan gelen izni kaldırır.</p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                        {permissionGroups.map((group) => <fieldset key={group.group} style={{ minWidth: 0, border: '1px solid #e2e8f0', borderRadius: 7, padding: 10 }}>
                            <legend style={{ padding: '0 5px', fontSize: 12, fontWeight: 700, color: '#475569' }}>{group.group}</legend>
                            {group.permissions.map((permission) => <label key={permission.code} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 105px', gap: 8, alignItems: 'center', padding: '4px 0', fontSize: 12, color: '#334155' }}>
                                <span title={permission.code}>{permission.name}</span>
                                <select value={groupPermissionValue(permission.code)} onChange={(event) => setGroupPermission(permission.code, event.target.value)} style={{ ...inputStyle, padding: '5px 7px', fontSize: 11 }}><option value="inherit">Devral</option><option value="grant">İzin ver</option><option value="deny">Engelle</option></select>
                            </label>)}
                        </fieldset>)}
                    </div>
                    <button disabled={busy || !groupForm.name.trim()} type="submit" style={{ ...buttonStyle, marginTop: 14, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>{busy ? 'Kaydediliyor…' : 'Grup izinlerini kaydet'}</button>
                </form>
            </div>}
        </main>
    );
}
