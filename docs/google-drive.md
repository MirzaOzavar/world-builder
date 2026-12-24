# Connecting Google Drive

World Builder keeps the user's computers equal through the user's own Google Drive. Google requires every program that
does so to be registered. The user registers it once, for themselves.

## Registering, once

1. Open [Google's page for personal applications](https://console.cloud.google.com/auth/overview/personal) with the
   Google account whose Drive will hold the files. An application of the kind "Personal mode" works only for the
   account that made it. It needs no review by Google, and the sign-in does not end after seven days as it does for an
   application in testing.
2. Accept the new project. It is the box that holds the settings.
3. Choose **Desktop app** as the application type, leave the box about AI agents empty, accept the terms and continue.
4. Choose **Download JSON** before closing the window. Google does not show the file again.
   The page of the registration had no "Client secrets" section when this was tried on 24 December 2026, so a lost
   file cannot be fetched there. Make a new registration instead.
5. Open the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com), check that the
   same project is chosen at the top, and choose **Enable**.

**The file never goes into this repository, an issue or a chat.** If it is lost or was seen by somebody else, delete
the client on Google's page and register again.

## On each computer

Choose **Connect Google Drive** in World Builder, choose the file, and sign in with the same account in the browser.
World Builder keeps the file's content and the sign-in in the password store of the computer: Credential Manager on
Windows, Keychain on macOS. After an update of World Builder, macOS may ask once whether it may read its own entry.

## What it can see

World Builder asks for `drive.file`: only files it made itself. They lie in a folder named World Builder. If the
folder is emptied by mistake, the computers fill it again.

A personal registration cannot be opened to others later. The application would then be registered anew, and the
computers, which hold everything, fill the new place.

Sources: [getting started with Google Auth Platform](https://support.google.com/cloud/answer/15544987),
[kinds of audience](https://support.google.com/cloud/answer/15549945),
[signing in from a program](https://developers.google.com/identity/protocols/oauth2/native-app).
