using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;

namespace HYS.Security;

public sealed class PermissionMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        if (IsAccountSecurityRequest(context.Request.Path))
        {
            var requiredPermission = IsAccountSecurityUpdateRequest(context.Request.Path)
                ? PermissionCatalog.AccountSecurityUpdatePermissionCode
                : PermissionCatalog.AccountSecurityPermissionCode;
            if (!context.User.HasClaim("permission", requiredPermission))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(new { message = "Bu işlem için Hesap Güvenliği izniniz bulunmuyor.", requiredPermission });
                return;
            }

            await next(context);
            return;
        }

        if (!context.Request.Path.StartsWithSegments("/api") ||
            context.GetEndpoint()?.Metadata.GetMetadata<IAllowAnonymous>() is not null ||
            context.Request.Path.StartsWithSegments("/api/auth"))
        {
            await next(context);
            return;
        }

        // Appearance settings are always personal and scoped to the authenticated user.
        if (context.Request.Path.StartsWithSegments("/api/userpreferences/appearance"))
        {
            await next(context);
            return;
        }

        var permission = ResolvePermission(context.Request.Path, context.Request.Method);
        if (permission is null)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { message = "Bu API işlemi için izin tanımlanmamış." });
            return;
        }

        var legacyIntegrationManage = permission.StartsWith("integrations.", StringComparison.Ordinal) && context.User.HasClaim("permission", "integrations.manage");
        if (!context.User.HasClaim("permission", permission) && !legacyIntegrationManage)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { message = "Bu işlem için yetkiniz bulunmuyor.", requiredPermission = permission });
            return;
        }

        await next(context);
    }

    private static bool IsAccountSecurityRequest(PathString path) =>
        path.Equals("/api/auth/two-factor/status", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/two-factor/setup", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/two-factor/enable", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/two-factor/disable", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/change-password", StringComparison.OrdinalIgnoreCase);

    private static bool IsAccountSecurityUpdateRequest(PathString path) =>
        path.Equals("/api/auth/two-factor/setup", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/two-factor/enable", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/two-factor/disable", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/auth/change-password", StringComparison.OrdinalIgnoreCase);

    private static string? ResolvePermission(PathString path, string method)
    {
        var parts = path.Value?.Split('/', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts is not { Length: >= 2 } || !parts[0].Equals("api", StringComparison.OrdinalIgnoreCase)) return null;
        var controller = parts[1].ToLowerInvariant();
        var isRead = HttpMethods.IsGet(method) || HttpMethods.IsHead(method);
        var isCreate = HttpMethods.IsPost(method);
        var isUpdate = HttpMethods.IsPut(method) || HttpMethods.IsPatch(method);
        var isDelete = HttpMethods.IsDelete(method);

        if (controller == "admin") return "users.manage";
        if (controller == "audit-logs") return isRead ? "audit-logs.read" : null;
        if (controller == "aiassistant") return null; // Chat is authenticated; each data tool checks its own permissions.
        if (controller == "shortcuts" || controller == "userpreferences")
            return isRead ? "settings.read" : (isCreate || isUpdate || isDelete) ? "settings.update" : null;
        if (controller == "warehouses") return Standard("warehouses");
        if (controller == "items") return Standard("items");
        if (controller == "itemmovements")
        {
            var transferRoute = parts.Length > 2 && parts[2] is "transfers" or "transfer";
            var module = transferRoute ? "warehouse-transfers" : "stock-movements";
            return Standard(module);
        }
        if (controller == "dataimport")
        {
            if (parts.Length > 2 && parts[2].Equals("execute", StringComparison.OrdinalIgnoreCase)) return isCreate ? "data-import.execute" : null;
            return isRead || isCreate ? "data-import.read" : null;
        }
        if (controller == "externalconnections")
        {
            if (parts.Length > 3 && parts[3].Equals("test", StringComparison.OrdinalIgnoreCase)) return isCreate ? "integrations.test" : null;
            return Standard("integrations");
        }
        if (controller == "fixedassets") return Standard("fixed-assets");
        if (controller == "currents" || controller == "currentdefinitions" || controller == "current-definitions") return Standard("currents");
        if (controller is "finance-movements" or "financemovements" or "finance-definitions" or "financedefinitions" or "finance-rates" or "financerates")
            return Standard("finance");
        if (controller == "asset-custodies")
        {
            if (parts.Length > 3 && parts[3].Equals("return", StringComparison.OrdinalIgnoreCase)) return isCreate ? "asset-custodies.update" : null;
            return Standard("asset-custodies");
        }
        if (controller == "sales-contracts") return Standard("contracts");
        if (controller == "work-order-definitions") return Standard("work-orders");
        if (controller == "work-orders")
        {
            if (parts.Any(part => part.Equals("costs", StringComparison.OrdinalIgnoreCase)))
                return isRead ? "work-orders.cost.read" : null;
            if (parts.Any(part => part.Equals("material-issue", StringComparison.OrdinalIgnoreCase)))
                return isCreate ? "work-orders.material-issue" : null;
            return Standard("work-orders");
        }
        if (controller == "progress-billings")
        {
            if (parts.Length > 3 && parts[3].Equals("approve", StringComparison.OrdinalIgnoreCase)) return isCreate ? "progress-billings.approve" : null;
            return Standard("progress-billings");
        }

        return null;

        string? Standard(string module) =>
            isRead ? $"{module}.read" :
            isCreate ? $"{module}.create" :
            isUpdate ? $"{module}.update" :
            isDelete ? $"{module}.delete" : null;
    }
}
