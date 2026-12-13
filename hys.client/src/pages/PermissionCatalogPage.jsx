import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../apiClient';

const ADMIN_URL = 'https://localhost:7027/api/admin';

export default function PermissionCatalogPage() {
    const [groups, setGroups] = useState([]);
    const [roles, setRoles] = useState([]);
    const [selectedRoleId, setSelectedRoleId] = useState('');
    const [search, setSearch] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        Promise.all([apiFetch(`${ADMIN_URL}/permissions`), apiFetch(`${ADMIN_URL}/roles`)])
            .then(async ([permissionResponse, roleResponse]) => {
                const [permissionData, roleData] = await Promise.all([permissionResponse.json(), roleResponse.json()]);
                if (!permissionResponse.ok || !roleResponse.ok) throw new Error('Yetki listesi yüklenemedi. Kullanıcı ve yetki yönetimi iznini kontrol edin.');
                if (cancelled) return;
                setGroups(permissionData);
                setRoles(roleData);
                setSelectedRoleId(String(roleData[0]?.id ?? ''));
            })
            .catch((loadError) => { if (!cancelled) setError(loadError.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    const selectedRole = roles.find((role) => String(role.id) === selectedRoleId);
    const normalizedSearch = search.trim().toLocaleLowerCase('tr-TR');
    const visibleGroups = useMemo(() => groups.map((group) => ({
        ...group,
        permissions: group.permissions.filter((permission) =>
            !normalizedSearch || `${permission.name} ${permission.code} ${group.group}`.toLocaleLowerCase('tr-TR').includes(normalizedSearch)),
    })).filter((group) => group.permissions.length > 0), [groups, normalizedSearch]);

    const card = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9 };
    const control = { padding: '9px 11px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#0f172a', font: 'inherit' };

    return (
        <main style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 28px', color: '#0f172a', fontFamily: 'system-ui, sans-serif' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
                <div><h1 style={{ margin: 0, fontSize: 23 }}>Yetki Kataloğu</h1><p style={{ margin: '6px 0 0', color: '#64748b', fontSize: 13 }}>Ekran menüsü, listeleme, kayıt işlemleri ve çıktılar için tanımlı izinler.</p></div>
                <input aria-label="Yetkilerde ara" placeholder="İzin veya modül ara…" value={search} onChange={(event) => setSearch(event.target.value)} style={{ ...control, width: 250 }} />
            </header>
            {error && <div role="alert" style={{ ...card, padding: 12, marginBottom: 14, color: '#b91c1c' }}>{error}</div>}
            <section style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, padding: 14, marginBottom: 16, flexWrap: 'wrap' }}>
                <label htmlFor="permission-role" style={{ fontSize: 13, fontWeight: 700 }}>Rol izinlerini incele</label>
                <select id="permission-role" value={selectedRoleId} onChange={(event) => setSelectedRoleId(event.target.value)} style={{ ...control, minWidth: 240 }}>
                    {roles.map((role) => <option key={role.id} value={role.id}>{role.name}{role.isSystemAdmin ? ' · Tam yetki' : ''}</option>)}
                </select>
                <span style={{ color: '#64748b', fontSize: 12 }}>{selectedRole?.isSystemAdmin ? 'Sistem yöneticisi tüm izinlere sahiptir.' : `${selectedRole?.permissionCodes?.length ?? 0} izin atanmış.`}</span>
                <span style={{ marginLeft: 'auto', color: '#64748b', fontSize: 12 }}>İzin atamak veya değiştirmek için Kullanıcı ve Yetki Yönetimi → Roller ve izinler ekranını açın.</span>
            </section>
            {loading ? <p>Yetkiler yükleniyor…</p> : visibleGroups.map((group) => (
                <section key={group.group} style={{ ...card, overflow: 'hidden', marginBottom: 14 }}>
                    <h2 style={{ margin: 0, padding: '12px 15px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: 15 }}>{group.group}</h2>
                    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead><tr style={{ color: '#475569', textAlign: 'left' }}>{['İzin', 'Kod', 'Seçili rolde'].map((title) => <th key={title} style={{ padding: '9px 14px', borderBottom: '1px solid #e2e8f0' }}>{title}</th>)}</tr></thead>
                        <tbody>{group.permissions.map((permission) => {
                            const granted = selectedRole?.permissionCodes?.includes(permission.code) || selectedRole?.isSystemAdmin;
                            return <tr key={permission.code} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '9px 14px' }}>{permission.name}</td>
                                <td style={{ padding: '9px 14px', color: '#64748b', fontFamily: 'ui-monospace, monospace' }}>{permission.code}</td>
                                <td style={{ padding: '9px 14px', color: granted ? '#166534' : '#64748b', fontWeight: 700 }}>{granted ? '✓ Var' : '— Yok'}</td>
                            </tr>;
                        })}</tbody>
                    </table></div>
                </section>
            ))}
            {!loading && visibleGroups.length === 0 && <div style={{ ...card, padding: 24, textAlign: 'center', color: '#64748b' }}>Aramaya uygun izin bulunamadı.</div>}
        </main>
    );
}
