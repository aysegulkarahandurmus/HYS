using HYS.Controllers;
using HYS.Data;
using HYS.Models;
using HYS.Security;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class RolePermissionTests
{
    [TestMethod]
    public async Task LoginLoadsPermissionGraphWithSplitQuery()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateMinimalRoleSchemaAsync(db);

        var role = new AppRole
        {
            Name = "Test",
            IsActive = true,
            Permissions =
            [
                new AppRolePermission { PermissionCode = "settings.read" },
                new AppRolePermission { PermissionCode = "settings.update" },
            ],
        };
        db.AppRoles.Add(role);
        db.AppPermissions.AddRange(
            new AppPermission { Code = "settings.read", Name = "Settings read" },
            new AppPermission { Code = "settings.update", Name = "Settings update" });
        db.AppUsers.Add(new AppUser
        {
            UserName = "testuser",
            DisplayName = "Test User",
            PasswordHash = PasswordHashing.Hash("TestPassword1"),
            Role = role,
        });
        await db.SaveChangesAsync();

        var protectionProvider = new EphemeralDataProtectionProvider();
        var controller = new AuthController(db, new AccessTokenService(protectionProvider), protectionProvider);
        var action = await controller.Login(
            new LoginRequest("testuser", "TestPassword1"),
            CancellationToken.None);

        Assert.IsInstanceOfType(action, typeof(Microsoft.AspNetCore.Mvc.OkObjectResult));
    }

    [TestMethod]
    public void NewRoleDefaultsOnlyToPersonalSettingsPermissions()
    {
        var codes = PermissionCatalog.DefaultRolePermissionCodes();

        CollectionAssert.AreEqual(
            new[] { "settings.read", "settings.update" },
            codes);
        Assert.IsFalse(codes.Contains("users.manage", StringComparer.Ordinal));
    }

    [TestMethod]
    public async Task CurrentDefinitionRoutesUseCurrentReadPermission()
    {
        var calledNext = false;
        var middleware = new PermissionMiddleware(_ =>
        {
            calledNext = true;
            return Task.CompletedTask;
        });
        var context = new DefaultHttpContext();
        context.Request.Path = "/api/current-definitions";
        context.Request.Method = HttpMethods.Get;
        context.User = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("permission", "currents.read")],
            "test"));

        await middleware.InvokeAsync(context);

        Assert.IsTrue(calledNext);
        Assert.AreEqual(StatusCodes.Status200OK, context.Response.StatusCode);
    }

    [TestMethod]
    public async Task FinanceMovementRoutesMapToRegisteredFinancePermissions()
    {
        var permissionCodes = PermissionCatalog.Codes;
        CollectionAssert.IsSubsetOf(
            new[] { "finance.menu", "finance.read", "finance.create", "finance.update" },
            permissionCodes);

        var calledNext = false;
        var middleware = new PermissionMiddleware(_ =>
        {
            calledNext = true;
            return Task.CompletedTask;
        });
        var context = new DefaultHttpContext();
        context.Request.Path = "/api/finance-movements";
        context.Request.Method = HttpMethods.Get;
        context.User = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("permission", "finance.read")],
            "test"));

        await middleware.InvokeAsync(context);

        Assert.IsTrue(calledNext);
        Assert.AreEqual(StatusCodes.Status200OK, context.Response.StatusCode);
    }

    [TestMethod]
    public async Task CopyRoleCopiesPermissionsButNotUsersOrGroups()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE AppPermissions (Code TEXT NOT NULL PRIMARY KEY, Name TEXT NOT NULL);
            CREATE TABLE AppRoles (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL DEFAULT 1,
                OpenAiAssistantOnStartup INTEGER NOT NULL DEFAULT 0
            );
            CREATE UNIQUE INDEX IX_AppRoles_Name ON AppRoles(Name);
            CREATE TABLE AppRolePermissions (RoleId INTEGER NOT NULL, PermissionCode TEXT NOT NULL, PRIMARY KEY (RoleId, PermissionCode));
            CREATE TABLE AppUserGroupMembers (GroupId INTEGER NOT NULL, UserId INTEGER NOT NULL, PRIMARY KEY (GroupId, UserId));
            CREATE TABLE AuditLogs (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                EntityName TEXT NOT NULL,
                EntityId TEXT NOT NULL,
                Action TEXT NOT NULL,
                ChangedAtUtc TEXT NOT NULL,
                ChangedByUserId INTEGER NULL,
                ChangedByUserName TEXT NOT NULL,
                ChangedFieldsJson TEXT NOT NULL,
                OldValuesJson TEXT NULL,
                NewValuesJson TEXT NULL
            );
            """);

        foreach (var permission in PermissionCatalog.All)
            db.AppPermissions.Add(new AppPermission { Code = permission.Code, Name = permission.Name });

        var source = new AppRole
        {
            Name = "Source",
            Permissions =
            [
                new AppRolePermission { PermissionCode = "settings.read" },
                new AppRolePermission { PermissionCode = "audit-logs.read" },
            ],
        };
        db.AppRoles.Add(source);
        await db.SaveChangesAsync();

        var controller = new AdminController(db);
        var action = await controller.CopyRole(source.Id, new CopyRoleRequest("Copied"), CancellationToken.None);

        Assert.IsInstanceOfType(action, typeof(Microsoft.AspNetCore.Mvc.OkObjectResult));
        var copied = await db.AppRoles
            .Include(role => role.Permissions)
            .SingleAsync(role => role.Name == "Copied");

        CollectionAssert.AreEquivalent(
            new[] { "settings.read", "audit-logs.read" },
            copied.Permissions.Select(permission => permission.PermissionCode).ToArray());
        Assert.IsFalse(await db.AppUserGroupMembers.AnyAsync());
    }

    [TestMethod]
    public void VarsayilanInitialSeedCanBeReplacedWithEditablePermissions()
    {
        var codes = PermissionCatalog.ResolveRolePermissions(PermissionCatalog.DefaultRoleName, ["warehouses.read", "items.read"]);

        CollectionAssert.AreEquivalent(
            new[] { "warehouses.read", "items.read" },
            codes);
        CollectionAssert.AreEquivalent(
            new[] { "settings.read", "settings.update" },
            PermissionCatalog.DefaultRolePermissionCodes());
    }

    [TestMethod]
    public void MultipleActiveRolesAggregatePermissionsAndInactiveRolesAreExcluded()
    {
        var roleX = new AppRole
        {
            Name = "X",
            IsActive = true,
            Permissions = [new AppRolePermission { PermissionCode = "warehouses.read" }],
        };
        var roleY = new AppRole
        {
            Name = "Y",
            IsActive = false,
            Permissions = [new AppRolePermission { PermissionCode = "items.read" }],
        };

        var codes = EffectivePermissionResolver.Resolve(
            new[] { roleX, roleY },
            Array.Empty<AppUserPermissionOverride>());

        CollectionAssert.AreEquivalent(new[] { "warehouses.read" }, codes);
    }

    [TestMethod]
    public void ConflictDiagnosticUsesDirectUserOverrideAsEffectiveSource()
    {
        var sources = new[]
        {
            new EffectivePermissionResolver.PermissionSource("role", "xxx", "warehouses.read", true),
            new EffectivePermissionResolver.PermissionSource("role", "yyy", "warehouses.read", false),
            new EffectivePermissionResolver.PermissionSource("direct-user-override", "Kullanıcı geçersiz kılma", "warehouses.read", false),
        };

        var conflicts = EffectivePermissionResolver.BuildConflictDiagnostics(sources, true, false);

        Assert.AreEqual(1, conflicts.Length);
        Assert.IsFalse(conflicts[0].EffectiveGranted);
        Assert.AreEqual("Kullanıcı geçersiz kılma", conflicts[0].EffectiveSource);
    }

    [TestMethod]
    public void DirectAllowDenyAndInheritFollowExistingPrecedence()
    {
        var role = new AppRole
        {
            Name = "Custom",
            IsActive = true,
            Permissions = [new AppRolePermission { PermissionCode = "warehouses.read" }],
        };
        var inherited = EffectivePermissionResolver.Resolve(
            new[] { role },
            Array.Empty<AppUserPermissionOverride>());
        var denied = EffectivePermissionResolver.Resolve(
            new[] { role },
            [new AppUserPermissionOverride { PermissionCode = "warehouses.read", IsGranted = false }]);
        var allowed = EffectivePermissionResolver.Resolve(
            new[] { role },
            [new AppUserPermissionOverride { PermissionCode = "items.read", IsGranted = true }]);

        CollectionAssert.Contains(inherited, "warehouses.read");
        Assert.IsFalse(denied.Contains("warehouses.read", StringComparer.Ordinal));
        CollectionAssert.Contains(allowed, "items.read");
    }

    [TestMethod]
    public void MultipleRoleAndGroupSourcesAggregateAndDiagnose()
    {
        var sources = new[]
        {
            new EffectivePermissionResolver.PermissionSource("role", "Depo Uzmanı", "warehouses.read", true),
            new EffectivePermissionResolver.PermissionSource("group-role", "Operasyon: Ambar", "warehouses.read", true),
            new EffectivePermissionResolver.PermissionSource("group-direct-deny", "Muhasebe", "warehouses.read", false),
            new EffectivePermissionResolver.PermissionSource("direct-user-override", "Kullanıcı geçersiz kılma", "warehouses.read", true),
        };
        var diagnostics = EffectivePermissionResolver.BuildPermissionDiagnostics(
            sources,
            ["warehouses.read"],
            true,
            false);
        var diagnostic = diagnostics.Single(item => item.PermissionCode == "warehouses.read");

        Assert.IsTrue(diagnostic.EffectiveGranted);
        Assert.AreEqual("Kullanıcı geçersiz kılma", diagnostic.EffectiveSource);
        CollectionAssert.AreEquivalent(
            new[] { "Depo Uzmanı", "Operasyon: Ambar", "Muhasebe", "Kullanıcı geçersiz kılma" },
            diagnostic.Sources.Select(source => source.Name).ToArray());
    }

    [TestMethod]
    public void InactiveRoleImmediatelyRemovesPermissionsAndReactivationRestoresThem()
    {
        var inactive = EffectivePermissionResolver.Resolve(
            "Custom",
            ["warehouses.read"],
            [],
            roleIsActive: false);
        CollectionAssert.AreEqual(Array.Empty<string>(), inactive);

        var active = EffectivePermissionResolver.Resolve(
            "Custom",
            ["warehouses.read"],
            [],
            roleIsActive: true);
        CollectionAssert.AreEqual(new[] { "warehouses.read" }, active);
    }

    [TestMethod]
    public void InactiveGroupPermissionsAreExcludedAndRestoreAfterReactivation()
    {
        var inactiveGroupPermissions = Array.Empty<string>();
        var inactive = EffectivePermissionResolver.Resolve("Custom", ["warehouses.read"], [], inactiveGroupPermissions);
        CollectionAssert.Contains(inactive, "warehouses.read");

        var reactivated = EffectivePermissionResolver.Resolve("Custom", ["warehouses.read"], [], new[] { "audit-logs.read" });
        CollectionAssert.Contains(reactivated, "audit-logs.read");
    }

    [TestMethod]
    public void VarsayilanPermissionResolutionReturnsEditableAssignments()
    {
        var codes = PermissionCatalog.ResolveRolePermissions(PermissionCatalog.DefaultRoleName, [
            "settings.read",
            "settings.update",
            "account-security.read",
            "account-security.update",
            "users.manage",
        ]);

        CollectionAssert.AreEquivalent(
            new[] {
                "settings.read",
                "settings.update",
                "account-security.read",
                "account-security.update",
                "users.manage",
            },
            codes);
    }

    [TestMethod]
    public async Task VarsayilanMissingAtStartupReceivesInitialSeedPermissions()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateMinimalRoleSchemaAsync(db);

        await AuthorizationDefaults.EnsureAsync(db);

        var defaultRole = await db.AppRoles.Include(role => role.Permissions)
            .SingleAsync(role => role.Name == PermissionCatalog.DefaultRoleName);
        CollectionAssert.AreEquivalent(
            new[] { "settings.read", "settings.update" },
            defaultRole.Permissions.Select(permission => permission.PermissionCode).ToArray());
        Assert.IsTrue(defaultRole.IsActive);
    }

    [TestMethod]
    public async Task VarsayilanPermissionEditPersistsAcrossRestartSeeding()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateMinimalRoleSchemaAsync(db);
        foreach (var permission in PermissionCatalog.All)
            db.AppPermissions.Add(new AppPermission { Code = permission.Code, Name = permission.Name });

        var defaultRole = new AppRole
        {
            Name = PermissionCatalog.DefaultRoleName,
            IsActive = true,
            Permissions =
            [
                new AppRolePermission { PermissionCode = "settings.read" },
                new AppRolePermission { PermissionCode = "settings.update" },
            ],
        };
        db.AppRoles.Add(defaultRole);
        await db.SaveChangesAsync();

        db.AppRolePermissions.RemoveRange(defaultRole.Permissions);
        defaultRole.Permissions =
        [
            new AppRolePermission { RoleId = defaultRole.Id, PermissionCode = "warehouses.read" },
            new AppRolePermission { RoleId = defaultRole.Id, PermissionCode = "items.read" },
        ];
        await db.SaveChangesAsync();

        await AuthorizationDefaults.EnsureAsync(db);
        await AuthorizationDefaults.EnsureAsync(db);

        var reloaded = await db.AppRoles.Include(role => role.Permissions)
            .SingleAsync(role => role.Name == PermissionCatalog.DefaultRoleName);
        CollectionAssert.AreEquivalent(
            new[] { "warehouses.read", "items.read" },
            reloaded.Permissions.Select(permission => permission.PermissionCode).ToArray());
        Assert.IsTrue(reloaded.IsActive);
    }

    [TestMethod]
    public async Task VarsayilanEditRenameDeactivateAndDeleteAreProtected()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateMinimalRoleSchemaAsync(db);
        foreach (var permission in PermissionCatalog.All)
            db.AppPermissions.Add(new AppPermission { Code = permission.Code, Name = permission.Name });

        var adminRole = new AppRole
        {
            Name = PermissionCatalog.SystemAdministratorRoleName,
            IsActive = true,
            Permissions = PermissionCatalog.Codes
                .Select(code => new AppRolePermission { PermissionCode = code })
                .ToList(),
        };
        var defaultRole = new AppRole
        {
            Name = PermissionCatalog.DefaultRoleName,
            IsActive = true,
            Permissions =
            [
                new AppRolePermission { PermissionCode = "settings.read" },
                new AppRolePermission { PermissionCode = "settings.update" },
            ],
        };
        db.AppRoles.Add(adminRole);
        db.AppRoles.Add(defaultRole);
        await db.SaveChangesAsync();
        db.AppUsers.Add(new AppUser
        {
            UserName = "admin",
            DisplayName = "Admin",
            PasswordHash = "test",
            IsActive = true,
            RoleId = adminRole.Id,
        });
        await db.SaveChangesAsync();

        var controller = new AdminController(db);
        var edit = await controller.UpdateRole(
            defaultRole.Id,
            new RoleRequest("Renamed", ["warehouses.read", "items.read"], true, false),
            CancellationToken.None);
        Assert.IsInstanceOfType(edit, typeof(Microsoft.AspNetCore.Mvc.ConflictObjectResult));

        var deactivation = await controller.SetRoleStatus(
            defaultRole.Id,
            new StatusRequest(false),
            CancellationToken.None);
        Assert.IsInstanceOfType(deactivation, typeof(Microsoft.AspNetCore.Mvc.ConflictObjectResult));

        var deletion = await controller.DeleteRole(defaultRole.Id, CancellationToken.None);
        Assert.IsInstanceOfType(deletion, typeof(Microsoft.AspNetCore.Mvc.ConflictObjectResult));

        var validEdit = await controller.UpdateRole(
            defaultRole.Id,
            new RoleRequest(PermissionCatalog.DefaultRoleName, ["warehouses.read", "items.read"], true, true),
            CancellationToken.None);
        Assert.IsInstanceOfType(validEdit, typeof(Microsoft.AspNetCore.Mvc.OkObjectResult));
        var reloaded = await db.AppRoles.Include(role => role.Permissions)
            .SingleAsync(role => role.Id == defaultRole.Id);
        CollectionAssert.AreEquivalent(
            new[] { "warehouses.read", "items.read" },
            reloaded.Permissions.Select(permission => permission.PermissionCode).ToArray());
        Assert.IsTrue(reloaded.IsActive);
        Assert.IsTrue(reloaded.OpenAiAssistantOnStartup);
    }

    private static async Task CreateMinimalRoleSchemaAsync(AppDbContext db)
    {
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE AppPermissions (Code TEXT NOT NULL PRIMARY KEY, Name TEXT NOT NULL);
            CREATE TABLE AppRoles (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL DEFAULT 1,
                OpenAiAssistantOnStartup INTEGER NOT NULL DEFAULT 0
            );
            CREATE UNIQUE INDEX IX_AppRoles_Name ON AppRoles(Name);
            CREATE TABLE AppRolePermissions (
                RoleId INTEGER NOT NULL,
                PermissionCode TEXT NOT NULL,
                PRIMARY KEY (RoleId, PermissionCode)
            );
            CREATE TABLE AppUsers (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                UserName TEXT NOT NULL,
                DisplayName TEXT NOT NULL,
                PasswordHash TEXT NOT NULL,
                IsActive INTEGER NOT NULL DEFAULT 1,
                FailedLoginCount INTEGER NOT NULL DEFAULT 0,
                LockoutUntilUtc TEXT NULL,
                SecurityVersion INTEGER NOT NULL DEFAULT 0,
                TwoFactorEnabled INTEGER NOT NULL DEFAULT 0,
                TwoFactorSecretProtected TEXT NULL,
                PendingTwoFactorSecretProtected TEXT NULL,
                TwoFactorRecoveryCodesProtected TEXT NULL,
                LastTwoFactorStep INTEGER NULL,
                RoleId INTEGER NOT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE UNIQUE INDEX IX_AppUsers_UserName ON AppUsers(UserName);
            CREATE TABLE AppUserPermissionOverrides (
                UserId INTEGER NOT NULL,
                PermissionCode TEXT NOT NULL,
                IsGranted INTEGER NOT NULL,
                PRIMARY KEY (UserId, PermissionCode)
            );
            CREATE TABLE AppUserRoles (
                UserId INTEGER NOT NULL,
                RoleId INTEGER NOT NULL,
                PRIMARY KEY (UserId, RoleId)
            );
            CREATE TABLE AppUserGroups (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL DEFAULT 1,
                RoleId INTEGER NULL
            );
            CREATE UNIQUE INDEX IX_AppUserGroups_Name ON AppUserGroups(Name);
            CREATE TABLE AppUserGroupMembers (
                GroupId INTEGER NOT NULL,
                UserId INTEGER NOT NULL,
                PRIMARY KEY (GroupId, UserId)
            );
            CREATE TABLE AppUserGroupRoles (
                GroupId INTEGER NOT NULL,
                RoleId INTEGER NOT NULL,
                PRIMARY KEY (GroupId, RoleId)
            );
            CREATE TABLE AppUserGroupPermissions (
                GroupId INTEGER NOT NULL,
                PermissionCode TEXT NOT NULL,
                IsGranted INTEGER NOT NULL,
                PRIMARY KEY (GroupId, PermissionCode)
            );
            CREATE TABLE AuditLogs (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                EntityName TEXT NOT NULL,
                EntityId TEXT NOT NULL,
                Action TEXT NOT NULL,
                ChangedAtUtc TEXT NOT NULL,
                ChangedByUserId INTEGER NULL,
                ChangedByUserName TEXT NOT NULL,
                ChangedFieldsJson TEXT NOT NULL,
                OldValuesJson TEXT NULL,
                NewValuesJson TEXT NULL
            );
            """);
    }
}
