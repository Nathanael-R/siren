# Running the playground on a device

The app stores only carry Expo Go for the newest SDK, and the playground pins SDK 57, so install a build instead. Use a release build to judge smoothness: development builds are much slower.

## Without a computer

GitHub can build the Android app. Add the `android build` label to a pull request, or run **Android preview** from the Actions tab. When it finishes, open the run on the phone while signed in to GitHub, download `siren-playground-android`, unzip it, and open the APK. The same run also plays both reply characters on an emulator.

## With a computer

Check out the branch, then install and enter the playground:

```sh
pnpm install
cd apps/playground
```

### Cloud build

Needs an Expo account with access to the project named in `app.json`.

```sh
npx eas-cli@latest login
npx eas-cli@latest build --profile preview --platform android
```

Open the link it prints on the phone and install the app.

For an iPhone, register the device first, then build with `--platform ios`. Apple requires a paid developer account for this.

```sh
npx eas-cli@latest device:create
npx eas-cli@latest build --profile preview --platform ios
```

`eas-build-post-install` compiles `@siren-ui/core`, which the app imports from `dist`.

### Local build

Needs the phone connected by cable, and Xcode on a Mac or Android Studio. A free Apple ID is enough for your own iPhone, but the app expires after a week.

```sh
pnpm --filter @siren-ui/core build
npx expo run:ios --device --configuration Release
npx expo run:android --device --variant release
```

Record results in the [device matrix](device-matrix.md).
