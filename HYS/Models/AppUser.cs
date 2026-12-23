namespace HYS.Models;

public sealed class AppUser
{
    public int Id { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public int FailedLoginCount { get; set; }
    public DateTime? LockoutUntilUtc { get; set; }
    public int SecurityVersion { get; set; }
    public bool TwoFactorEnabled { get; set; }
    public string? TwoFactorSecretProtected { get; set; }
    public string? PendingTwoFactorSecretProtected { get; set; }
    public string? TwoFactorRecoveryCodesProtected { get; set; }
    public long? LastTwoFactorStep { get; set; }
    public int RoleId { get; set; }
    public AppRole Role { get; set; } = null!;
    public ICollection<AppUserRole> Roles { get; set; } = new List<AppUserRole>();
    public ICollection<AppUserPermissionOverride> PermissionOverrides { get; set; } = new List<AppUserPermissionOverride>();
    public ICollection<AppUserGroupMember> GroupMemberships { get; set; } = new List<AppUserGroupMember>();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class AppUserGroup
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public int? RoleId { get; set; }
    public AppRole? Role { get; set; }
    public ICollection<AppUserGroupRole> Roles { get; set; } = new List<AppUserGroupRole>();
    public ICollection<AppUserGroupMember> Members { get; set; } = new List<AppUserGroupMember>();
    public ICollection<AppUserGroupPermission> Permissions { get; set; } = new List<AppUserGroupPermission>();
}

public sealed class AppUserGroupMember
{
    public int GroupId { get; set; }
    public AppUserGroup Group { get; set; } = null!;
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
}

public sealed class AppUserGroupPermission
{
    public int GroupId { get; set; }
    public AppUserGroup Group { get; set; } = null!;
    public string PermissionCode { get; set; } = string.Empty;
    public AppPermission Permission { get; set; } = null!;
    public bool IsGranted { get; set; }
}

public sealed class AppRole
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public bool OpenAiAssistantOnStartup { get; set; }
    public ICollection<AppRolePermission> Permissions { get; set; } = new List<AppRolePermission>();
}

public sealed class AppPermission
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}

public sealed class AppRolePermission
{
    public int RoleId { get; set; }
    public AppRole Role { get; set; } = null!;
    public string PermissionCode { get; set; } = string.Empty;
    public AppPermission Permission { get; set; } = null!;
}

public sealed class AppUserRole
{
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public int RoleId { get; set; }
    public AppRole Role { get; set; } = null!;
}

public sealed class AppUserGroupRole
{
    public int GroupId { get; set; }
    public AppUserGroup Group { get; set; } = null!;
    public int RoleId { get; set; }
    public AppRole Role { get; set; } = null!;
}
