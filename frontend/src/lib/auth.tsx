import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from './api';
import type { Profile, School } from './models';
import { applyDocumentLocale } from './document-locale';
import type { LanguageCode } from './language-codes';

interface AuthState {
  loading: boolean;
  authError: string | null;
  profile: Profile | null;
  school: School | null;
  signIn: (schoolCode: string, email: string, password: string) => Promise<string | null>;
  signUpSchool: (
    email: string,
    password: string,
    fullName: string,
    schoolName: string,
    country: string,
    currency: string,
    timezone: string,
    preferredLanguage: LanguageCode
  ) => Promise<string | null>;
  signOut: () => Promise<string | null>;
  acceptInvitation: (schoolCode: string, token: string, password: string) => Promise<string | null>;
  acceptPortalInvitation: (schoolCode: string, token: string, password: string) => Promise<string | null>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string | null>;
  updateLanguage: (language: LanguageCode) => Promise<string | null>;
  updateProfilePhoto: (photoUrl: string | null) => Promise<string | null>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [school, setSchool] = useState<School | null>(null);

  const applyContext = useCallback((context: { profile: Profile; school: School }) => {
    setProfile(context.profile);
    setSchool(context.school);
    applyDocumentLocale(context.profile.preferred_language, context.school.locale);
    document.documentElement.dataset.timezone = context.school.timezone;
    setAuthError(null);
  }, []);

  useEffect(() => {
    let active = true;
    api.auth.me()
      .then((context) => {
        if (active) applyContext(context);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (!(error instanceof ApiError && error.status === 401)) {
          setAuthError(error instanceof Error ? error.message : 'Could not connect to the server.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyContext]);

  const signIn = async (schoolCode: string, email: string, password: string): Promise<string | null> => {
    try {
      applyContext(await api.auth.login(schoolCode, email, password));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Sign-in failed.';
    }
  };

  const signUpSchool = async (
    email: string,
    password: string,
    fullName: string,
    schoolName: string,
    country: string,
    currency: string,
    timezone: string,
    preferredLanguage: LanguageCode
  ): Promise<string | null> => {
    try {
      applyContext(await api.auth.register({
        email,
        password,
        full_name: fullName,
        school_name: schoolName,
        country,
        currency,
        timezone,
        preferred_language: preferredLanguage,
      }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'School registration failed.';
    }
  };

  const signOut = async (): Promise<string | null> => {
    try {
      await api.auth.logout();
      setProfile(null);
      setSchool(null);
      setAuthError(null);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not sign out.';
    }
  };

  const acceptInvitation = async (schoolCode: string, token: string, password: string): Promise<string | null> => {
    try {
      applyContext(await api.auth.acceptInvitation(schoolCode, token, password));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not accept invitation.';
    }
  };

  const acceptPortalInvitation = async (schoolCode: string, token: string, password: string): Promise<string | null> => {
    try {
      applyContext(await api.auth.acceptPortalInvitation(schoolCode, token, password));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not accept portal invitation.';
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<string | null> => {
    try {
      applyContext(await api.auth.changePassword(currentPassword, newPassword));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not change password.';
    }
  };

  const updateLanguage = async (language: LanguageCode): Promise<string | null> => {
    try {
      applyContext(await api.auth.updateLanguage(language));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not update language preference.';
    }
  };

  const updateProfilePhoto = async (photoUrl: string | null): Promise<string | null> => {
    try {
      applyContext(await api.auth.updateProfilePhoto(photoUrl));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not update profile picture.';
    }
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        authError,
        profile,
        school,
        signIn,
        signUpSchool,
        signOut,
        acceptInvitation,
        acceptPortalInvitation,
        changePassword,
        updateLanguage,
        updateProfilePhoto,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
