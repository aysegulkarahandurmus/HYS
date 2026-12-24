import { useEffect, useState } from 'react';
import { apiFetch } from '../apiClient';
import { formatPermissionSources, getDirectOverrideValue } from '../utils/userPermissionDiagnostics.js';
import ActionButton from '../components/ActionButton';

const ADMIN_URL = 'https://localhost:7027/api/admin';
const emptyUser = { userName: '', displayName: '', password: '', roleId: '', roleIds: [], isActive: true };
const emptyRole = { id: 0, name: '', permissionCodes: ['settings.read', 'settings.update'], isSystemAdmin: false, isDefaultRole: false, isBuiltIn: false, isActive: true, openAiAssistantOnStartup: false };
const emptyGroup = { id: 0, name: '', roleId: '', roleIds: [], permissionOverrides: [], users: [], isEveryone: false, isActive: true };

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
    const [userFilter, setUserFilter] = useState('active');
    const [roleFilter, setRoleFilter] = useState('active');
    const [groupFilter, setGroupFilter] = useState('active');
    const [userPermissionDetail, setUserPermissionDetail] = useState(null);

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
            setUserForm(emptyUser); setUserPermissionDetail(null); setNotice('Kullanıcı kaydedildi.'); await load();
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

    const copyRole = async (role) => {
        const proposedName = window.prompt('Yeni rol adı', `${role.name} Kopya`);
        if (proposedName === null) return;
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${ADMIN_URL}/roles/${role.id}/copy`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: proposedName }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Rol kopyalanamadı.');
            setNotice('Rol kopyalandı. İzinler kopyalandı; üyelikler eklenmedi.');
            await load();
            setRoleForm({ ...result, isSystemAdmin: false });
        } catch (copyError) { setError(copyError.message); }
        finally { setBusy(false); }
    };

    const setStatus = async (kind, item, isActive) => {
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${ADMIN_URL}/${kind}/${item.id}/status`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isActive }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Durum değiştirilemedi.');
            await load();
            setNotice(isActive ? 'Kayıt yeniden etkinleştirildi.' : 'Kayıt devre dışı bırakıldı.');
        } catch (statusError) { setError(statusError.message); }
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
                    roleIds: groupForm.roleIds.map(Number),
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

    const openUserPermissions = async (user) => {
        setUserForm({ id: user.id, userName: user.userName, displayName: user.displayName, password: '', roleId: user.roleId, roleIds: user.roleIds || [user.roleId], isActive: user.isActive, isSystemAdmin: user.isSystemAdmin });
        setError('');
        try {
            const response = await apiFetch(`${ADMIN_URL}/users/${user.id}/permissions`);
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Kullanıcı izinleri yüklenemedi.');
            setUserPermissionDetail(result);
        } catch (loadError) {
            setUserPermissionDetail(null);
            setError(loadError.message);
        }
    };

    const setUserPermission = async (permissionCode, value) => {
        if (!userPermissionDetail?.id) return;
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(
                `${ADMIN_URL}/users/${userPermissionDetail.id}/permissions/${encodeURIComponent(permissionCode)}`,
                value === 'inherit'
                    ? { method: 'DELETE' }
                    : { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isGranted: value === 'grant' }) },
            );
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Kullanıcı izni kaydedilemedi.');
            const detailResponse = await apiFetch(`${ADMIN_URL}/users/${userPermissionDetail.id}/permissions`);
            const detail = await detailResponse.json().catch(() => ({}));
            if (!detailResponse.ok) throw new Error(detail.message || 'İzin özeti yenilenemedi.');
            setUserPermissionDetail(detail);
            setNotice(result.isInherited ? 'Kullanıcı izni role/gruplara devredildi.' : 'Kullanıcı izni kaydedildi.');
            await load();
        } catch (saveError) {
            setError(saveError.message);
        } finally {
            setBusy(false);
        }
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
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                    <select value={userFilter} onChange={(event) => setUserFilter(event.target.value)} style={inputStyle} aria-label="Kullanıcı durumu filtresi"><option value="all">Tüm kullanıcılar</option><option value="active">Etkin kullanıcılar</option><option value="inactive">Pasif kullanıcılar</option></select>
                </div>
                <section style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}><thead><tr style={{ background: '#f8fafc', textAlign: 'left' }}>{['Kullanıcı', 'Ad Soyad', 'Rol', 'Gruplar', 'Durum', ''].map((title) => <th key={title} style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>{title}</th>)}</tr></thead><tbody>
                        {users.filter((user) => userFilter === 'all' || (userFilter === 'active' ? user.isActive : !user.isActive)).map((user) => <tr key={user.id} style={{ borderBottom: '1px solid #f1f5f9' }}><td style={{ padding: 10 }}>{user.userName}</td><td style={{ padding: 10 }}>{user.displayName}</td><td style={{ padding: 10 }}>{user.isSystemAdmin ? 'Admin · Tam yetki' : (user.roleNames || [user.roleName]).join(', ')}</td><td style={{ padding: 10 }}>{(user.groupNames || []).join(', ') || '—'}</td><td style={{ padding: 10, color: user.isActive ? '#166534' : '#991b1b' }}>{user.isActive ? 'Etkin' : 'Kapalı'}</td><td style={{ padding: 10, display: 'flex', gap: 6 }}><ActionButton action="edit" variant="edit" onClick={() => openUserPermissions(user)}>Düzenle</ActionButton>{!user.isSystemAdmin && <button type="button" disabled={busy} style={buttonStyle} onClick={() => setStatus('users', user, !user.isActive)}>{user.isActive ? 'Devre dışı bırak' : 'Etkinleştir'}</button>}</td></tr>)}
                        {users.filter((user) => userFilter === 'all' || (userFilter === 'active' ? user.isActive : !user.isActive)).length === 0 && <tr><td colSpan="6" style={{ padding: 20, color: '#64748b', textAlign: 'center' }}>Kullanıcı bulunamadı.</td></tr>}
                    </tbody></table>
                </section>
                <form onSubmit={saveUser} style={{ display: 'grid', gap: 11, padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <strong>{userForm.id ? 'Kullanıcıyı düzenle' : 'Kullanıcı ekle'}</strong>
                    <input required minLength="3" maxLength="60" placeholder="Kullanıcı adı" value={userForm.userName} onChange={(event) => setUserForm({ ...userForm, userName: event.target.value })} style={inputStyle} />
                    <input required maxLength="100" placeholder="Ad Soyad" value={userForm.displayName} onChange={(event) => setUserForm({ ...userForm, displayName: event.target.value })} style={inputStyle} />
                    <input type="password" minLength="10" maxLength="200" required={!userForm.id} placeholder={userForm.id ? 'Parolayı değiştirmek için doldurun' : 'Başlangıç parolası (en az 10 karakter)'} value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} style={inputStyle} />
                    <fieldset disabled={userForm.isSystemAdmin} style={{ border: '1px solid #e2e8f0', borderRadius: 7, padding: 8, margin: 0 }}>
                        <legend style={{ padding: '0 5px', fontSize: 12, fontWeight: 700, color: '#475569' }}>Atanan roller</legend>
                        {roles.filter((role) => role.isActive).map((role) => <label key={role.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0', fontSize: 12 }}>
                            <input type="checkbox" checked={(userForm.roleIds || []).includes(role.id)} onChange={(event) => setUserForm((current) => {
                                const roleIds = event.target.checked
                                    ? [...(current.roleIds || []), role.id]
                                    : (current.roleIds || []).filter((id) => id !== role.id);
                                return { ...current, roleIds, roleId: roleIds[0] || '' };
                            })} />
                            {role.isSystemAdmin ? 'Admin · Tam yetki' : role.name}
                        </label>)}
                    </fieldset>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#334155', fontSize: 13 }}><input type="checkbox" disabled={userForm.isSystemAdmin} checked={userForm.isActive} onChange={(event) => setUserForm({ ...userForm, isActive: event.target.checked })} /> Hesap etkin{userForm.isSystemAdmin && ' · Admin hesabı her zaman etkin kalır'}</label>
                    <div style={{ display: 'flex', gap: 8 }}><button disabled={busy} type="submit" style={{ ...buttonStyle, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>Kaydet</button><button type="button" onClick={() => { setUserForm(emptyUser); setUserPermissionDetail(null); }} style={buttonStyle}>Temizle</button></div>
                </form>
                {userPermissionDetail && <section style={{ gridColumn: '1 / -1', minWidth: 0, overflowX: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9, padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        <strong>{userPermissionDetail.displayName || userPermissionDetail.userName} · Bireysel izinler</strong>
                        {userPermissionDetail.isSystemAdmin && <span style={{ color: '#1e40af', fontSize: 12 }}>Admin hesabında doğrudan izin değiştirme korunmuştur.</span>}
                    </div>
                    <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead><tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                            {['İzin', 'Doğrudan kullanıcı ayarı', 'Rol/grup kaynakları', 'Etkili sonuç', 'Etkili kaynak'].map((title) => <th key={title} style={{ padding: 9, borderBottom: '1px solid #e2e8f0' }}>{title}</th>)}
                        </tr></thead>
                        <tbody>{(userPermissionDetail.diagnostics || []).map((diagnostic) => {
                            const directValue = getDirectOverrideValue(userPermissionDetail.overrides, diagnostic.permissionCode);
                            return <tr key={diagnostic.permissionCode} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: 9 }}><strong>{diagnostic.permissionLabel}</strong><div style={{ color: '#64748b', fontFamily: 'monospace', fontSize: 11 }}>{diagnostic.permissionCode}</div></td>
                                <td style={{ padding: 9 }}><select
                                    aria-label={`${diagnostic.permissionLabel} kullanıcı izni`}
                                    disabled={busy || userPermissionDetail.isSystemAdmin}
                                    value={directValue}
                                    onChange={(event) => setUserPermission(diagnostic.permissionCode, event.target.value)}
                                    style={{ ...inputStyle, padding: '6px 7px', width: '100%', maxWidth: 130 }}>
                                    <option value="inherit">Devral</option><option value="grant">İzin ver</option><option value="deny">Engelle</option>
                                </select></td>
                                <td style={{ padding: 9, color: '#475569' }}>{formatPermissionSources(diagnostic.sources)}</td>
                                <td style={{ padding: 9 }}><span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: 999, background: diagnostic.effectiveGranted ? '#dcfce7' : '#fee2e2', color: diagnostic.effectiveGranted ? '#166534' : '#991b1b', fontWeight: 700 }}>{diagnostic.effectiveGranted ? 'İzinli' : 'Yok'}</span></td>
                                <td style={{ padding: 9 }}>{diagnostic.effectiveSource}</td>
                            </tr>;
                        })}</tbody>
                    </table>
                </section>}
            </div> : tab === 'roles' ? <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr)', gap: 20, marginTop: 20, alignItems: 'start' }}>
                <section style={{ padding: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><strong>Roller</strong><select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} style={{ ...inputStyle, padding: '6px' }}><option value="all">Tümü</option><option value="active">Etkin</option><option value="inactive">Pasif</option></select></div><div style={{ display: 'grid', gap: 7, marginTop: 10 }}>
                    {[
                        ...roles.filter((role) => role.isSystemAdmin),
                        ...roles.filter((role) => role.isDefaultRole),
                        ...roles.filter((role) => !role.isBuiltIn && (roleFilter === 'all' || (roleFilter === 'active' ? role.isActive : !role.isActive))),
                    ].map((role) => <div key={role.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: 6 }}>
                        <button type="button" onClick={() => setRoleForm({ ...role, permissionCodes: [...role.permissionCodes] })} style={{ ...buttonStyle, textAlign: 'left', background: roleForm.id === role.id ? '#dbeafe' : '#fff' }}>{role.isBuiltIn ? `🔒 ${role.name}${role.isSystemAdmin ? ' · Tam yetki' : ''}` : role.name}</button>
                        {!role.isBuiltIn && <button type="button" disabled={busy} onClick={() => copyRole(role)} style={buttonStyle} title="Rolü kopyala">Kopyala</button>}
                        {role.isBuiltIn
                            ? <span style={{ ...buttonStyle, cursor: 'default', color: '#64748b', background: '#f8fafc' }} title="Korunan yerleşik rol">Korunan</span>
                            : <label style={{ ...buttonStyle, display: 'flex', alignItems: 'center', gap: 6 }} title="Rol etkin durumu"><input type="checkbox" checked={role.isActive} disabled={busy} onChange={(event) => setStatus('roles', role, event.target.checked)} />{role.isActive ? 'Etkin' : 'Pasif'}</label>}
                    </div>)}
                    <ActionButton action="add" variant="secondary" onClick={() => setRoleForm(emptyRole)}>Yeni Rol</ActionButton>
                </div></section>
                <form onSubmit={saveRole} style={{ padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}><div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}><strong style={{ whiteSpace: 'nowrap' }}>Rol adı</strong><input required disabled={roleForm.isSystemAdmin || roleForm.isDefaultRole} maxLength="80" value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} style={{ ...inputStyle, flex: 1 }} /></div>
                    {roleForm.isSystemAdmin && <div style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: '#eff6ff', color: '#1e40af', fontSize: 12 }}>Admin rolü tüm izinlere sahiptir. Bu rol değiştirilemez ve hiçbir izni kaldırılamaz.</div>}
                    {roleForm.isDefaultRole && <div style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: '#eff6ff', color: '#1e40af', fontSize: 12 }}>Varsayilan yerleşik roldür; adı, durumu ve yerleşik kimliği korunur. İzinleri düzenlenebilir.</div>}
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, color: '#334155', fontSize: 13 }}>
                        <input type="checkbox" disabled={roleForm.isSystemAdmin} checked={Boolean(roleForm.openAiAssistantOnStartup)} onChange={(event) => setRoleForm({ ...roleForm, openAiAssistantOnStartup: event.target.checked })} />
                        Yapay Zekâ Asistanı oturum açılışında otomatik açılsın
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>{permissionGroups.map((group) => <fieldset key={group.group} style={{ minWidth: 0, border: '1px solid #e2e8f0', borderRadius: 7, padding: 10 }}><legend style={{ padding: '0 5px', fontSize: 12, fontWeight: 700, color: '#475569' }}>{group.group}</legend>{group.permissions.map((permission) => <label key={permission.code} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '4px 0', fontSize: 12, color: '#334155' }}><input type="checkbox" disabled={roleForm.isSystemAdmin} checked={roleForm.permissionCodes.includes(permission.code)} onChange={() => togglePermission(permission.code)} />{permission.name}</label>)}</fieldset>)}</div>
                    <button disabled={busy || roleForm.isSystemAdmin} type="submit" style={{ ...buttonStyle, marginTop: 14, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>{roleForm.isSystemAdmin ? 'Değiştirilemeyen Admin rolü' : 'Rol ve açılış ayarını kaydet'}</button>
                </form>
            </div> : <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr)', gap: 20, marginTop: 20, alignItems: 'start' }}>
                <section style={{ padding: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><strong>Gruplar</strong><select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)} style={{ ...inputStyle, padding: '6px' }}><option value="all">Tümü</option><option value="active">Etkin</option><option value="inactive">Pasif</option></select></div>
                    <div style={{ display: 'grid', gap: 7, marginTop: 10 }}>
                        {groups.filter((group) => groupFilter === 'all' || (groupFilter === 'active' ? group.isActive : !group.isActive)).map((group) => <div key={group.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 6 }}><button type="button" onClick={() => setGroupForm({ ...group, roleId: group.roleId ? String(group.roleId) : '', roleIds: group.roleIds || (group.roleId ? [group.roleId] : []), permissionOverrides: [...group.permissionOverrides] })} style={{ ...buttonStyle, textAlign: 'left', background: groupForm.id === group.id ? '#dbeafe' : '#fff' }}>{group.isEveryone ? '🔒 ' : ''}{group.name} · {group.users?.length ?? group.userIds?.length ?? 0} kullanıcı</button>{!group.isEveryone && <button type="button" disabled={busy} onClick={() => setStatus('groups', group, !group.isActive)} style={buttonStyle}>{group.isActive ? 'Pasif yap' : 'Etkin yap'}</button>}</div>)}
                        <ActionButton action="add" variant="secondary" onClick={() => setGroupForm(emptyGroup)}>Yeni Grup</ActionButton>
                    </div>
                </section>
                <form onSubmit={saveGroup} style={{ padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                        <strong style={{ whiteSpace: 'nowrap' }}>Grup adı</strong>
                        <input required maxLength="80" disabled={groupForm.isEveryone} value={groupForm.name} onChange={(event) => setGroupForm({ ...groupForm, name: event.target.value })} style={{ ...inputStyle, flex: 1 }} />
                        <fieldset disabled={groupForm.isEveryone} style={{ border: '1px solid #e2e8f0', borderRadius: 7, padding: 8, margin: 0 }}>
                            <legend style={{ padding: '0 5px', fontSize: 12, fontWeight: 700, color: '#475569' }}>Atanan roller</legend>
                            {roles.filter((role) => !role.isSystemAdmin && role.isActive).map((role) => <label key={role.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0', fontSize: 12 }}>
                                <input type="checkbox" checked={(groupForm.roleIds || []).includes(role.id)} onChange={(event) => setGroupForm((current) => {
                                    const roleIds = event.target.checked
                                        ? [...(current.roleIds || []), role.id]
                                        : (current.roleIds || []).filter((id) => id !== role.id);
                                    return { ...current, roleIds, roleId: roleIds[0] || '' };
                                })} />
                                {role.name}
                            </label>)}
                        </fieldset>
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
