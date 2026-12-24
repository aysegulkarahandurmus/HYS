const ICON_PATHS = {
    cancel: (
        <>
            <path d="M18 6 6 18M6 6l12 12" />
        </>
    ),
    add: (
        <>
            <path d="M12 5v14M5 12h14" />
        </>
    ),
    edit: (
        <>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </>
    ),
    delete: (
        <>
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6" />
        </>
    ),
    refresh: (
        <>
            <path d="M20 11a8 8 0 1 0-2.3 5.7" />
            <path d="M20 4v7h-7" />
        </>
    ),
    save: (
        <>
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
            <path d="M17 21v-8H7v8M7 3v5h8" />
        </>
    ),
};

export default function ActionButton({
    action,
    variant = 'primary',
    type = 'button',
    children,
    icon,
    className = '',
    ...props
}) {
    const iconName = icon || action;

    return (
        <button
            type={type}
            className={`hys-action-button hys-action-button--${variant}${className ? ` ${className}` : ''}`}
            {...props}
        >
            {iconName && ICON_PATHS[iconName] ? (
                <svg
                    className="hys-action-button__icon"
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    {ICON_PATHS[iconName]}
                </svg>
            ) : null}
            <span>{children}</span>
        </button>
    );
}
