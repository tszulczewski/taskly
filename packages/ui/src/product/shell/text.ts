/** The shell's texts; a plain module, so Server Components can read them too. */

export interface ThemeToggleText {
  label: string;
  dark: string;
  light: string;
}

export const defaultThemeToggleText: ThemeToggleText = {
  label: "Theme",
  dark: "Dark",
  light: "Light",
};

export const plThemeToggleText: ThemeToggleText = {
  label: "Motyw",
  dark: "Ciemny",
  light: "Jasny",
};

export interface AppHeaderText extends ThemeToggleText {
  appName: string;
  /** The page links (spec E04): their list's name, and one link per page. */
  navigation: string;
  tasks: string;
  shopping: string;
  signOut: string;
  signOutThisDevice: string;
  signOutOtherDevices: string;
  signOutFailed: string;
  signOutOtherDevicesFailed: string;
}

export const defaultAppHeaderText: AppHeaderText = {
  ...defaultThemeToggleText,
  appName: "Taskly",
  navigation: "Pages",
  tasks: "Tasks",
  shopping: "Shopping",
  signOut: "Sign out",
  signOutThisDevice: "Sign out of this device",
  signOutOtherDevices: "Sign out of other devices",
  signOutFailed: "Could not sign out. Try again.",
  signOutOtherDevicesFailed: "Could not sign out other devices. Try again.",
};

export const plAppHeaderText: AppHeaderText = {
  ...plThemeToggleText,
  appName: "Taskly",
  navigation: "Strony",
  tasks: "Zadania",
  shopping: "Zakupy",
  signOut: "Wyloguj się",
  signOutThisDevice: "Wyloguj się na tym urządzeniu",
  signOutOtherDevices: "Wyloguj się na innych urządzeniach",
  signOutFailed: "Nie udało się wylogować. Spróbuj ponownie.",
  signOutOtherDevicesFailed: "Nie udało się wylogować innych urządzeń. Spróbuj ponownie.",
};
