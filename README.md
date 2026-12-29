# All Things 3D Printing

A static bookmark library intended for GitHub Pages.

## Deploy

1. Push this folder to a GitHub repository.
2. In repository settings, open **Pages**.
3. Set **Build and deployment** to **GitHub Actions**.
4. Use the `Deploy GitHub Pages` workflow.

`library.json` lists the category files that make up the shared library. Each category lives in `categories/<slug>/category.json`, with its `name` at the top. IDs are not needed in these files: the app derives its internal category key from the name and bookmark keys from the category name and URL.

To add a bookmark, edit the `category.json` file for its category and add a bookmark object with a `title` and `url`. Keep the existing fields and formatting in that file. Browser edits, display preferences, and usage counts are stored in local browser storage; changes to the shared library should be submitted through a pull request.

To add a category, create a directory under `categories/` with a `category.json` file, then add its relative path to the `categories` list in `library.json`.

Downloaded backups also omit IDs. The app can still restore older backups that contain them.
