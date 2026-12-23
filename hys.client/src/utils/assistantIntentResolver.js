import { getMenuScreens } from '../data/menuRegistry.js';

export const normalizeTurkish = (value) => String(value ?? '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');

const normalizePhrase = (value) => normalizeTurkish(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

const generatedAliases = (screen) => {
    const label = normalizePhrase(screen.label);
    const aliases = [label, ...(screen.aliases || []).map(normalizePhrase)];
    const listableSuffix = /^(.*?)\s+(?:tanimlari|tanimlar|kartlari|kayitlari)$/u;
    const match = label.match(listableSuffix);
    if (match?.[1]) {
        aliases.push(`${match[1]} listesi`, `${match[1]} listele`);
    }
    const caseSuffixes = [
        'i', 'ı', 'u', 'ü', 'yi', 'yı', 'yu', 'yü', 'ni', 'nı', 'nu', 'nü',
        'e', 'a', 'ye', 'ya', 'ne', 'na', 'nin', 'nın', 'nun', 'nün',
        'de', 'da', 'te', 'ta', 'den', 'dan', 'ten', 'tan', 'nde', 'nda', 'nte', 'nta', 'nden', 'ndan', 'nten', 'ntan',
    ];
    const inflectedAliases = aliases.flatMap((alias) => {
        const words = alias.split(' ');
        const lastWord = words.pop();
        return caseSuffixes.map((suffix) => [...words, `${lastWord}${suffix}`].join(' '));
    });
    return [...new Set([...aliases, ...inflectedAliases].filter(Boolean))];
};

const containsPhrase = (text, phrase) => (` ${text} `).includes(` ${phrase} `);

const hasNavigationVerb = (normalized) => (
    /\b(?:ac|goster|listele|liste|getir|gec|git|goruntule)\w*\b/u.test(normalized)
);

export const findScreenMention = (value, screens = getMenuScreens()) => {
    const normalized = normalizePhrase(value);
    if (!normalized) return null;

    const matches = screens.flatMap((screen) => generatedAliases(screen)
        .filter((alias) => containsPhrase(normalized, alias))
        .map(() => screen));
    if (!matches.length) return null;

    const uniqueScreens = [...new Map(matches.map((screen) => [screen.id, screen])).values()];
    return uniqueScreens.length === 1 ? uniqueScreens[0] : null;
};

export const findNavigationCommand = (value, permissions = [], menuTree) => {
    const normalized = normalizePhrase(value);
    const screen = findScreenMention(value, menuTree ? getMenuScreens(menuTree) : getMenuScreens());
    if (!screen || (!hasNavigationVerb(normalized) && normalized !== normalizePhrase(screen.label) &&
        !generatedAliases(screen).includes(normalized))) return null;
    if (screen.public) return screen;
    return screen.permission && permissions.includes(screen.permission) ? screen : null;
};
