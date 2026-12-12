namespace HYS.Models;

public sealed class AppUserPermissionOverride
{
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string PermissionCode { get; set; } = string.Empty;
    public AppPermission Permission { get; set; } = null!;
    public bool IsGranted { get; set; }
}
