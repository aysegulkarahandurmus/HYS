# HYS AI Handoff

This repository is an ASP.NET Core 10 / Entity Framework Core SQL Server application for HYS with a separate React/Vite client.

## Continue locally

1. Open `C:\Muammer\Projects\HYS`.
2. Review `git status --short` and the current commit conventions.
3. Use the local SQL Server LocalDB instance `HYS` for development. Local connection configuration belongs in ignored `HYS/appsettings.json` or user secrets; use `HYS/appsettings.Example.json` only as a non-secret template.
4. Never add passwords, connection strings containing secrets, tokens, or API keys to tracked files. The configured local connection uses Windows/Integrated Security.
5. Apply pending schema changes:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\migrate.ps1
   ```

6. Dry-run the generated migration SQL:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\migrate.ps1 -DryRun
   ```

7. Run the focused automation check:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-MigrationAutomation.ps1
   ```

## Migration conventions

- EF Core migrations live in `HYS/Migrations`.
- `AppDbContext` is in `HYS/Data/AppDbContext.cs`; entity configuration also lives there.
- Create migrations with the repository project:

  ```powershell
  dotnet ef migrations add <PascalCaseMigrationName> --project .\HYS\HYS.csproj --context AppDbContext
  ```

- Review and test the migration, then commit both migration files and the model snapshot.
- The local database is migrated automatically by `post-commit` after a Git commit. Install or repair the hook locally:

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-post-commit-hook.ps1
  ```

The hook is machine-local and is not tracked in Git. The repository script it invokes is tracked and is safe to run manually.

## Project structure

- `HYS/`: ASP.NET Core API, EF Core models/context, migrations, and server configuration.
- `HYS.API/`: separate weather sample/API project; the main application is `HYS/`.
- `hys.client/`: React/Vite client.
- `docs/`: product and implementation documentation.
- `scripts/`: local database migration and validation automation.

## Navigation and AI intent rule

- Keep menu labels, screen IDs, hierarchy, aliases, and screen permissions in `hys.client/src/data/menuRegistry.js`; derive both rendered menus and AI navigation discovery from that canonical registry.
- Do not add a separate AI-only screen catalogue or permission map. Add concise domain synonyms only when useful, and rely on shared Turkish normalization and generated list/definition forms for ordinary phrasing.
- Preserve access checks and return no navigation result when a phrase is ambiguous. Add focused tests for new screens and intent variants when changing this registry or the resolver.

## Commit conventions

Use short imperative English summaries, for example `Add work order definitions and standardize screens`.
