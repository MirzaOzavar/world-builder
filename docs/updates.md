# Updates

Eä the World Builder looks for a new version every time it opens, before it shows anything else. If there is one, it
downloads it, closes, puts it in place and opens again. Without internet, or when something goes wrong, it opens as it
is. The version is shown at the bottom left, and choosing it tells more.

## Setting it up, once on each computer

The repository is private, so a computer needs a token to read the releases. The token can only read this repository.
It cannot change anything, and it does not open any other repository.

1. In Eä the World Builder choose the version at the bottom left, then **Open the page on GitHub**. The name, the permission
   (Contents, read-only) and no expiration are filled in.
2. Under **Repository access** choose **Only select repositories**, then world-builder.
3. Choose **Generate token** and copy it. GitHub shows it only once.
4. Paste it in Eä the World Builder and choose **Save**. It is kept in the password store of the computer.

Each computer has its own token, so one can be deleted without the other. **A token never goes into this repository, an
issue or a chat.** To take a computer's access away, delete its token on
[GitHub's page](https://github.com/settings/personal-access-tokens).

## How a version gets there

The `window` workflow builds and tests the installers for a pull request. When it is merged and its version is new, the
`release` workflow publishes those same files, after checking that they were built from exactly what was merged.

The application uses a download only if it has the checksum that GitHub tells over the protected connection. So a new
version is trusted as far as the GitHub account is, as when an installer is downloaded by hand. There is no separate
signature. If the application is ever given to others, it needs one, and certificates from Microsoft and Apple.

- **Windows:** the installer runs by itself and shows only its progress.
- **macOS:** the application replaces itself in the Applications folder. macOS may ask once to allow this, in System
  Settings, Privacy & Security, App Management. After an update it asks again whether Eä the World Builder may read its entry in
  the Keychain, because the application is not signed with a certificate from Apple.

A version that could not be installed is not tried again by itself, so the application always opens. Choosing the
version at the bottom left then tells why, and **Open the installer** downloads and opens the usual installer. On a Mac
only dragging Eä the World Builder onto Applications is left, which macOS always allows.

On a Mac, Eä the World Builder must be opened from the Applications folder. Opened from the window of the installer, or from
the Downloads folder, it runs from a place that nobody can change, and cannot update itself.

## What is new

After an update a window lists what was added, changed, fixed or removed since the version that was last opened on that
computer. It opens once. Help > What's new shows all versions. The notes are in `app/src/patch-notes.ts` and come with
the application, so they need no internet. `npm run build` stops if the version has no note.

Sources: [tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens),
[releases](https://docs.github.com/en/rest/releases/releases).
