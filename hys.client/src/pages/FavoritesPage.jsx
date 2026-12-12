import { apiFetch } from '../apiClient';
import { useCallback, useEffect, useState } from 'react';

const FAVORITES_URL = 'https://localhost:7027/api/userpreferences/favorites';

const eventToCombo = (e) => {
    const ignoredKeys = ['Control', 'Shift', 'Alt', 'Meta'];
    if (ignoredKeys.includes(e.key)) return null;

    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    let keyName = e.key;
    if (keyName === ' ') keyName = 'Space';
    else if (keyName.length === 1) keyName = keyName.toUpperCase();

    parts.push(keyName);
    return parts.join('+');
};

function FavoritesPage({
    favorites,
    availableScreens,
    onFavoritesChange,
    onNavigate,
    onCapturingChange,
}) {
    const [selectedScreenId, setSelectedScreenId] = useState('');
    const [newShortcutKey, setNewShortcutKey] = useState('');
    const [capturingTarget, setCapturingTarget] = useState(null);
    const [error, setError] = useState('');

    const availableToAdd = availableScreens.filter(
        (screen) => !favorites.some((favorite) => favorite.screenId === screen.id)
    );

    const selectedScreenIdForAdd = availableToAdd.some(
        (screen) => screen.id === selectedScreenId
    )
        ? selectedScreenId
        : availableToAdd[0]?.id ?? '';

    const updateShortcut = useCallback(async (fav, combo) => {
        setError('');

        try {
            const response = await apiFetch(`${FAVORITES_URL}/${fav.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    screenId: fav.screenId,
                    screenTitle: fav.screenTitle,
                    shortcutKey: combo || null,
                }),
            });

            if (!response.ok) {
                throw new Error(
                    (await response.text()) || 'Kısayol güncellenemedi.'
                );
            }

            const updated = await response.json();
            onFavoritesChange(
                favorites.map((favorite) =>
                    favorite.id === fav.id ? updated : favorite
                )
            );
        } catch (err) {
            setError(err.message);
        }
    }, [favorites, onFavoritesChange]);

    useEffect(() => {
        onCapturingChange(capturingTarget !== null);
        return () => onCapturingChange(false);
    }, [capturingTarget, onCapturingChange]);

    useEffect(() => {
        if (!capturingTarget) return undefined;

        const handleKeyDown = async (e) => {
            const combo = eventToCombo(e);
            if (!combo) return;

            e.preventDefault();
            e.stopPropagation();

            if (capturingTarget.type === 'new') {
                setNewShortcutKey(combo);
                setCapturingTarget(null);
                setError('');
                return;
            }

            if (capturingTarget.type === 'edit') {
                const fav = capturingTarget.fav;
                setCapturingTarget(null);
                await updateShortcut(fav, combo);
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [capturingTarget, updateShortcut]);

    const handleAddFavorite = async (e) => {
        e.preventDefault();
        setError('');

        const screenObj = availableScreens.find(
            (screen) => screen.id === selectedScreenIdForAdd
        );
        if (!screenObj) return;

        try {
            const response = await apiFetch(FAVORITES_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    screenId: screenObj.id,
                    screenTitle: screenObj.label,
                    shortcutKey: newShortcutKey.trim() || null,
                }),
            });

            if (!response.ok) {
                throw new Error((await response.text()) || 'Eklenemedi.');
            }

            const created = await response.json();
            onFavoritesChange([...favorites, created]);
            setNewShortcutKey('');
        } catch (err) {
            setError(err.message);
        }
    };

    const handleDelete = async (favId) => {
        setError('');

        try {
            const response = await apiFetch(`${FAVORITES_URL}/${favId}`, {
                method: 'DELETE',
            });

            if (!response.ok) {
                throw new Error('Kaldırılamadı.');
            }

            onFavoritesChange(
                favorites.filter((favorite) => favorite.id !== favId)
            );
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div
            style={{
                padding: '24px 32px',
                backgroundColor: '#ffffff',
                minHeight: 'calc(100vh - 58px)',
                textAlign: 'left',
            }}
        >
            <div
                style={{
                    borderBottom: '2px solid #e2e8f0',
                    paddingBottom: '12px',
                    marginBottom: '20px',
                }}
            >
                <h2 style={{ margin: 0, fontSize: '20px' }}>
                    ⭐ Sık Kullanılanlar ve Hızlı Kısayollar
                </h2>
                <p
                    style={{
                        margin: '6px 0 0',
                        fontSize: '13px',
                        color: '#64748b',
                    }}
                >
                    En çok kullandığın ekranları buraya ekleyebilir, her birine
                    klavye kısayolu atayarak tek tuşla o sayfaya geçebilirsin.
                </p>
            </div>

            {error && (
                <div
                    style={{
                        padding: '12px',
                        marginBottom: '16px',
                        backgroundColor: '#fee2e2',
                        color: '#991b1b',
                        borderRadius: '8px',
                        fontSize: '14px',
                    }}
                >
                    {error}
                </div>
            )}

            <form
                onSubmit={handleAddFavorite}
                style={{
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-end',
                    flexWrap: 'wrap',
                    padding: '16px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    marginBottom: '24px',
                }}
            >
                <div style={{ minWidth: '240px', flex: 1 }}>
                    <label
                        style={{
                            display: 'block',
                            fontSize: '13px',
                            fontWeight: '600',
                            marginBottom: '4px',
                        }}
                    >
                        Eklenecek Ekran
                    </label>
                    <select
                        value={selectedScreenIdForAdd}
                        onChange={(e) => setSelectedScreenId(e.target.value)}
                        disabled={availableToAdd.length === 0}
                        style={{
                            width: '100%',
                            padding: '9px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#1e293b',
                        }}
                    >
                        {availableToAdd.length === 0 ? (
                            <option value="">
                                Tüm hazır ekranlar zaten eklendi
                            </option>
                        ) : (
                            availableToAdd.map((screen) => (
                                <option key={screen.id} value={screen.id}>
                                    {screen.label}
                                </option>
                            ))
                        )}
                    </select>
                </div>

                <div style={{ minWidth: '210px' }}>
                    <label
                        style={{
                            display: 'block',
                            fontSize: '13px',
                            fontWeight: '600',
                            marginBottom: '4px',
                        }}
                    >
                        Özel Kısayol (Opsiyonel)
                    </label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                            type="button"
                            onClick={() => setCapturingTarget({ type: 'new' })}
                            style={{
                                flex: 1,
                                padding: '9px 12px',
                                borderRadius: '6px',
                                border:
                                    capturingTarget?.type === 'new'
                                        ? '2px solid #2563eb'
                                        : '1px solid #cbd5e1',
                                backgroundColor:
                                    capturingTarget?.type === 'new'
                                        ? '#eff6ff'
                                        : '#ffffff',
                                color:
                                    capturingTarget?.type === 'new'
                                        ? '#1d4ed8'
                                        : '#1e293b',
                                fontWeight: '600',
                                cursor: 'pointer',
                            }}
                        >
                            {capturingTarget?.type === 'new'
                                ? 'Tuşa basın...'
                                : newShortcutKey || 'Tıkla ve tuşa bas (Örn: F4)'}
                        </button>

                        {newShortcutKey && (
                            <button
                                type="button"
                                onClick={() => setNewShortcutKey('')}
                                title="Kısayolu temizle"
                                style={{
                                    padding: '0 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                    color: '#64748b',
                                    cursor: 'pointer',
                                }}
                            >
                                ×
                            </button>
                        )}
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={availableToAdd.length === 0}
                    title={availableToAdd.length === 0
                        ? 'Eklenecek uygun ekran bulunmuyor'
                        : `${availableToAdd.find((screen) => screen.id === selectedScreenIdForAdd)?.label || 'Seçili ekran'} ekranını sık kullanılanlara ekle`}
                    aria-label={availableToAdd.length === 0
                        ? 'Eklenecek uygun ekran bulunmuyor'
                        : `${availableToAdd.find((screen) => screen.id === selectedScreenIdForAdd)?.label || 'Seçili ekran'} ekranını sık kullanılanlara ekle`}
                    style={{
                        width: 40,
                        height: 40,
                        padding: 0,
                        backgroundColor:
                            availableToAdd.length === 0 ? '#cbd5e1' : '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        fontWeight: '600',
                        cursor:
                            availableToAdd.length === 0
                                ? 'not-allowed'
                                : 'pointer',
                        fontSize: 20,
                    }}
                >
                    <span aria-hidden="true">＋</span>
                </button>
            </form>

            <div
                style={{
                    overflowX: 'auto',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                }}
            >
                <table
                    style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        textAlign: 'left',
                        fontSize: '14px',
                    }}
                >
                    <thead>
                        <tr
                            style={{
                                backgroundColor: '#f1f5f9',
                                borderBottom: '2px solid #cbd5e1',
                            }}
                        >
                            <th style={{ padding: '12px' }}>Ekran Adı</th>
                            <th style={{ padding: '12px' }}>Atanmış Kısayol</th>
                            <th style={{ padding: '12px', textAlign: 'right' }}>
                                İşlemler
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {favorites.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={3}
                                    style={{
                                        padding: '24px',
                                        textAlign: 'center',
                                        color: '#64748b',
                                    }}
                                >
                                    Henüz sık kullanılan ekran eklenmedi.
                                    Yukarıdan en çok kullandığın ekranları
                                    ekleyebilirsin.
                                </td>
                            </tr>
                        ) : (
                            favorites.map((fav) => {
                                const isCapturing =
                                    capturingTarget?.type === 'edit' &&
                                    capturingTarget.fav?.id === fav.id;

                                return (
                                    <tr
                                        key={fav.id}
                                        style={{
                                            borderBottom: '1px solid #e2e8f0',
                                        }}
                                    >
                                        <td
                                            style={{
                                                padding: '12px',
                                                fontWeight: '600',
                                            }}
                                        >
                                            ⭐ {fav.screenTitle}
                                        </td>
                                        <td style={{ padding: '12px' }}>
                                            <div
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setCapturingTarget({
                                                            type: 'edit',
                                                            fav,
                                                        })
                                                    }
                                                    style={{
                                                        minWidth: '170px',
                                                        padding: '6px 12px',
                                                        borderRadius: '6px',
                                                        border: isCapturing
                                                            ? '2px solid #2563eb'
                                                            : '1px solid #cbd5e1',
                                                        backgroundColor:
                                                            isCapturing
                                                                ? '#eff6ff'
                                                                : '#f8fafc',
                                                        color: isCapturing
                                                            ? '#1d4ed8'
                                                            : '#1e293b',
                                                        fontWeight: '600',
                                                        fontSize: '13px',
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {isCapturing
                                                        ? 'Yeni tuşa basın...'
                                                        : fav.shortcutKey ||
                                                        'Kısayol Ata'}
                                                </button>

                                                {fav.shortcutKey && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            updateShortcut(
                                                                fav,
                                                                ''
                                                            )
                                                        }
                                                        title="Kısayolu kaldır"
                                                        style={{
                                                            padding: '5px 9px',
                                                            borderRadius: '6px',
                                                            border: '1px solid #cbd5e1',
                                                            backgroundColor:
                                                                '#ffffff',
                                                            color: '#64748b',
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        ×
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                        <td
                                            style={{
                                                padding: '12px',
                                                textAlign: 'right',
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: 'inline-flex',
                                                    gap: '8px',
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onNavigate(fav.screenId)
                                                    }
                                                    style={{
                                                        padding: '7px 14px',
                                                        backgroundColor: '#0f766e',
                                                        color: '#ffffff',
                                                        border: 'none',
                                                        borderRadius: '6px',
                                                        fontWeight: '600',
                                                        fontSize: '13px',
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    Ekranı Aç →
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleDelete(fav.id)
                                                    }
                                                    style={{
                                                        padding: '7px 12px',
                                                        backgroundColor: '#fee2e2',
                                                        color: '#991b1b',
                                                        border: '1px solid #fecaca',
                                                        borderRadius: '6px',
                                                        fontWeight: '600',
                                                        fontSize: '13px',
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    Kaldır
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default FavoritesPage;
