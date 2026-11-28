import { type AuthSessionResult, createAllGoAuthClient, createApiClient } from '@allgo/api-client';
import type { PublicAuthProvidersResponse, TwoStepMethod } from '@allgo/common';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { type AllGoAuthTheme, shadcnTokens } from './theme.js';

export interface AllGoAuthScreenProps {
  appId: 'customer' | 'merchant' | 'partner' | 'hub' | 'admin' | string;
  apiBaseUrl: string;
  platform?: 'ANDROID' | 'IOS';
  title?: string;
  subtitle?: string;
  colorScheme?: 'light' | 'dark';
  themeOverrides?: Partial<AllGoAuthTheme>;
  oauthRedirectUrl?: string;
  oauthCode?: string | null;
  oauthError?: string | null;
  onOAuthPress?: (providerSlug: string, authorizeUrl: string) => Promise<void> | void;
  onAuthenticated: (result: AuthSessionResult) => void;
}

type AuthStep = 'identifier' | 'password' | 'signup' | 'otp' | 'two_factor' | 'forgot_password';

export function AllGoAuthScreen({
  appId,
  apiBaseUrl,
  platform,
  title = 'Sign in to AllGo',
  subtitle,
  colorScheme,
  themeOverrides,
  oauthRedirectUrl = 'allgo://auth/callback',
  oauthCode,
  oauthError,
  onOAuthPress,
  onAuthenticated,
}: AllGoAuthScreenProps) {
  const systemScheme = useColorScheme();
  const resolvedScheme: 'light' | 'dark' =
    colorScheme ?? (systemScheme === 'dark' ? 'dark' : 'light');

  const theme = useMemo<AllGoAuthTheme>(
    () => ({ ...shadcnTokens[resolvedScheme], ...themeOverrides }),
    [resolvedScheme, themeOverrides],
  );
  const styles = useMemo(() => createStyles(theme), [theme]);

  const resolvedPlatform: 'ANDROID' | 'IOS' =
    platform ?? (Platform.OS === 'ios' ? 'IOS' : 'ANDROID');

  const authClient = useMemo(() => {
    const http = createApiClient({
      baseUrl: apiBaseUrl,
      client: 'mobile',
      appId,
      credentials: 'omit',
    });
    return createAllGoAuthClient(http, {
      baseUrl: apiBaseUrl,
      appId,
      platform: resolvedPlatform,
    });
  }, [apiBaseUrl, appId, resolvedPlatform]);

  const [policy, setPolicy] = useState<PublicAuthProvidersResponse | null>(null);
  const [loadingPolicy, setLoadingPolicy] = useState(true);

  const [step, setStep] = useState<AuthStep>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'phone' | 'email'>('phone');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpChannel, setOtpChannel] = useState<'phone' | 'email'>('phone');

  // 2FA / Two-step OTP state
  const [twoFactorToken, setTwoFactorToken] = useState('');
  const [twoFactorMethods, setTwoFactorMethods] = useState<TwoStepMethod[]>(['totp']);
  const [selectedTwoFactorMethod, setSelectedTwoFactorMethod] = useState<TwoStepMethod>('totp');
  const [twoFactorOtpSentTo, setTwoFactorOtpSentTo] = useState<string | null>(null);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  // Reset password state
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleAuthResponse = useCallback(
    (res: AuthSessionResult) => {
      if (res.requiresTwoFactor && res.twoFactorToken) {
        setTwoFactorToken(res.twoFactorToken);
        const methods: TwoStepMethod[] = res.methods?.length ? res.methods : ['totp'];
        setTwoFactorMethods(methods);
        setSelectedTwoFactorMethod(res.preferredMethod ?? methods[0] ?? 'totp');
        setMaskedPhone(res.maskedPhone ?? null);
        setMaskedEmail(res.maskedEmail ?? null);
        setTwoFactorOtpSentTo(null);
        setTwoFactorCode('');
        setStep('two_factor');
        return;
      }
      onAuthenticated(res);
    },
    [onAuthenticated],
  );

  const loadPolicy = useCallback(async () => {
    setLoadingPolicy(true);
    setError(null);
    try {
      const data = await authClient.getPublicProviders();
      setPolicy(data);
      if (data.methods.phoneEnabled && !data.methods.emailEnabled) {
        setIdentifierType('phone');
      } else if (data.methods.emailEnabled && !data.methods.phoneEnabled) {
        setIdentifierType('email');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load authentication settings.');
    } finally {
      setLoadingPolicy(false);
    }
  }, [authClient]);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  useEffect(() => {
    if (oauthError) {
      setError(oauthError);
    }
  }, [oauthError]);

  useEffect(() => {
    if (!oauthCode) return;
    let active = true;
    setSubmitting(true);
    setError(null);
    authClient
      .exchangeOAuthCode(oauthCode)
      .then((res) => {
        if (active) handleAuthResponse(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Social sign-in failed.');
        }
      })
      .finally(() => {
        if (active) setSubmitting(false);
      });
    return () => {
      active = false;
    };
  }, [authClient, handleAuthResponse, oauthCode]);

  const dynamicSubtitle = useMemo(() => {
    if (subtitle) return subtitle;
    if (!policy) return 'Sign in to continue';
    const { phoneEnabled, emailEnabled, passwordEnabled, otpEnabled } = policy.methods;
    if (phoneEnabled && !emailEnabled && otpEnabled && !passwordEnabled) {
      return 'Enter your mobile number to receive a 6-digit OTP.';
    }
    if (emailEnabled && !phoneEnabled && passwordEnabled && !otpEnabled) {
      return 'Sign in with your email and password.';
    }
    return 'Choose your preferred sign-in method to continue.';
  }, [policy, subtitle]);

  const placeholder = useMemo(() => {
    if (!policy) return '';
    if (policy.methods.phoneEnabled && !policy.methods.emailEnabled) return '';
    if (policy.methods.emailEnabled && !policy.methods.phoneEnabled) return '';
    return '';
  }, [policy]);

  const identifierLabel = useMemo(() => {
    if (!policy) return 'Mobile Number or Email';
    if (policy.methods.phoneEnabled && !policy.methods.emailEnabled) return 'Mobile Number';
    if (policy.methods.emailEnabled && !policy.methods.phoneEnabled) return 'Email Address';
    return 'Mobile Number or Email';
  }, [policy]);

  const handleIdentifierSubmit = async () => {
    if (!policy) return;
    const trimmed = identifier.trim();
    if (!trimmed) {
      setError('Please enter your mobile number or email.');
      return;
    }

    setError(null);
    setInfo(null);
    setSubmitting(true);

    try {
      const lookup = await authClient.lookupIdentifier(trimmed);
      setIdentifier(lookup.normalizedIdentifier);
      setIdentifierType(lookup.identifierType);

      if (lookup.identifierType === 'phone') {
        if (lookup.availableMethods.phoneOtp && !lookup.availableMethods.password) {
          await authClient.sendPhoneOtp(lookup.normalizedIdentifier);
          setOtpChannel('phone');
          setOtpCode('');
          setInfo(`OTP sent to ${lookup.normalizedIdentifier}`);
          setStep('otp');
        } else if (lookup.availableMethods.password) {
          setStep('password');
        } else {
          throw new Error('Phone sign-in is not available for this app.');
        }
      } else if (
        lookup.availableMethods.password &&
        (lookup.exists || !lookup.availableMethods.emailOtp)
      ) {
        if (!lookup.exists && lookup.allowSelfSignup && policy.methods.emailPassword) {
          setStep('signup');
        } else {
          setStep('password');
        }
      } else if (lookup.availableMethods.emailOtp) {
        await authClient.sendEmailOtp(lookup.normalizedIdentifier);
        setOtpChannel('email');
        setOtpCode('');
        setInfo(`Verification code sent to ${lookup.normalizedIdentifier}`);
        setStep('otp');
      } else {
        throw new Error('Email sign-in is not available for this app.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to continue.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordLogin = async () => {
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await authClient.loginWithPassword(identifier, password);
      handleAuthResponse(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async () => {
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await authClient.registerWithEmail(
        identifier,
        password,
        fullName.trim() || undefined,
      );
      handleAuthResponse(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    const code = otpCode.trim();
    if (code.length < 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res =
        otpChannel === 'phone'
          ? await authClient.verifyPhoneOtp(identifier, code)
          : await authClient.verifyEmailOtp(identifier, code);
      handleAuthResponse(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchToOtp = async () => {
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      if (identifierType === 'phone') {
        await authClient.sendPhoneOtp(identifier);
        setOtpChannel('phone');
        setInfo(`OTP sent to ${identifier}`);
      } else {
        await authClient.sendEmailOtp(identifier);
        setOtpChannel('email');
        setInfo(`Verification code sent to ${identifier}`);
      }
      setOtpCode('');
      setStep('otp');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendTwoStepOtp = async (channel: 'phone' | 'email') => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await authClient.sendTwoFactorOtp(twoFactorToken, channel);
      const dest = res.destination ?? channel;
      setTwoFactorOtpSentTo(dest);
      setInfo(`Two-step code sent to ${dest}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send two-step code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyTwoFactor = async () => {
    const code = twoFactorCode.trim();
    if (!code) {
      setError('Please enter your verification code.');
      return;
    }
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await authClient.verifyTwoFactorLogin(
        twoFactorToken,
        code,
        selectedTwoFactorMethod,
        selectedTwoFactorMethod === 'backup_code',
      );
      handleAuthResponse(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid two-factor code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPasswordReset = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await authClient.forgotPassword(identifier);
      setInfo(`Password reset code sent to ${identifier}.`);
      setStep('forgot_password');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetCode.trim() || newPassword.length < 8) {
      setError('Enter the 6-digit code and a new password (min 8 characters).');
      return;
    }
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await authClient.resetPassword(identifier, resetCode.trim(), newPassword);
      setInfo('Password updated. You can now sign in.');
      setPassword('');
      setStep('password');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuthProviderPress = async (slug: string) => {
    setError(null);
    setInfo(null);
    try {
      const url = authClient.getOAuthAuthorizeUrl(slug, oauthRedirectUrl);
      if (onOAuthPress) {
        await onOAuthPress(slug, url);
      } else {
        await Linking.openURL(url);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to open social sign-in.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.headerRow}>
                <Text style={styles.cardTitle}>{title}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{appId.toUpperCase()}</Text>
                </View>
              </View>
              <Text style={styles.cardDescription}>{dynamicSubtitle}</Text>
            </View>

            <View style={styles.cardContent}>
              {error ? (
                <View style={[styles.alert, styles.alertDestructive]}>
                  <Text style={styles.alertDestructiveText}>{error}</Text>
                </View>
              ) : null}

              {info ? (
                <View style={styles.alert}>
                  <Text style={styles.alertText}>{info}</Text>
                </View>
              ) : null}

              {loadingPolicy ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator color={theme.primary} />
                  <Text style={styles.mutedText}>Loading sign-in options...</Text>
                </View>
              ) : !policy ? (
                <Pressable style={styles.buttonOutline} onPress={() => void loadPolicy()}>
                  <Text style={styles.buttonOutlineText}>Retry</Text>
                </Pressable>
              ) : step === 'identifier' ? (
                <View style={styles.stack}>
                  {(policy?.methods.phoneEnabled || policy?.methods.emailEnabled) && (
                    <View style={styles.stack}>
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>{identifierLabel}</Text>
                        <TextInput
                          style={styles.input}
                          value={identifier}
                          onChangeText={setIdentifier}
                          placeholder={placeholder}
                          placeholderTextColor={theme.mutedForeground}
                          autoCapitalize="none"
                          autoCorrect={false}
                          keyboardType={
                            policy.methods.phoneEnabled && !policy.methods.emailEnabled
                              ? 'phone-pad'
                              : policy.methods.emailEnabled && !policy.methods.phoneEnabled
                                ? 'email-address'
                                : 'default'
                          }
                          editable={!submitting}
                        />
                      </View>

                      <Pressable
                        style={[styles.buttonPrimary, submitting && styles.buttonDisabled]}
                        onPress={handleIdentifierSubmit}
                        disabled={submitting}
                      >
                        <Text style={styles.buttonPrimaryText}>
                          {submitting
                            ? 'Please wait...'
                            : policy.methods.otpEnabled && !policy.methods.passwordEnabled
                              ? 'Send OTP'
                              : 'Continue'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {policy?.methods.oauth && policy.oauthProviders.length > 0 && (
                    <View style={styles.stack}>
                      {(policy.methods.phoneEnabled || policy.methods.emailEnabled) && (
                        <View style={styles.separatorRow}>
                          <View style={styles.separatorLine} />
                          <Text style={styles.separatorText}>OR</Text>
                          <View style={styles.separatorLine} />
                        </View>
                      )}
                      {policy.oauthProviders.map((provider) => (
                        <Pressable
                          key={provider.slug}
                          style={styles.buttonOutline}
                          onPress={() => handleOAuthProviderPress(provider.slug)}
                          disabled={submitting}
                        >
                          <Text style={styles.buttonOutlineText}>
                            Continue with {provider.displayName}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              ) : step === 'password' ? (
                <View style={styles.stack}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.mutedText}>{identifier}</Text>
                    <Pressable
                      onPress={() => {
                        setStep('identifier');
                        setPassword('');
                        setError(null);
                      }}
                    >
                      <Text style={styles.linkText}>Change</Text>
                    </Pressable>
                  </View>

                  <View style={styles.fieldGroup}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.label}>Password</Text>
                      <Pressable onPress={handleRequestPasswordReset} disabled={submitting}>
                        <Text style={styles.linkText}>Forgot password?</Text>
                      </Pressable>
                    </View>
                    <TextInput
                      style={styles.input}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Enter your password"
                      placeholderTextColor={theme.mutedForeground}
                      secureTextEntry
                      autoCapitalize="none"
                      editable={!submitting}
                    />
                  </View>

                  <Pressable
                    style={[styles.buttonPrimary, submitting && styles.buttonDisabled]}
                    onPress={handlePasswordLogin}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonPrimaryText}>
                      {submitting ? 'Signing in...' : 'Sign In'}
                    </Text>
                  </Pressable>

                  {((identifierType === 'phone' && policy?.methods.phoneOtp) ||
                    (identifierType === 'email' && policy?.methods.emailOtp)) && (
                    <Pressable
                      style={styles.buttonOutline}
                      onPress={handleSwitchToOtp}
                      disabled={submitting}
                    >
                      <Text style={styles.buttonOutlineText}>Sign in with OTP instead</Text>
                    </Pressable>
                  )}
                </View>
              ) : step === 'signup' ? (
                <View style={styles.stack}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.mutedText}>{identifier}</Text>
                    <Pressable
                      onPress={() => {
                        setStep('identifier');
                        setPassword('');
                        setError(null);
                      }}
                    >
                      <Text style={styles.linkText}>Change</Text>
                    </Pressable>
                  </View>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Full Name</Text>
                    <TextInput
                      style={styles.input}
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Your full name"
                      placeholderTextColor={theme.mutedForeground}
                      editable={!submitting}
                    />
                  </View>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Create Password (for {appId})</Text>
                    <TextInput
                      style={styles.input}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Minimum 8 characters"
                      placeholderTextColor={theme.mutedForeground}
                      secureTextEntry
                      autoCapitalize="none"
                      editable={!submitting}
                    />
                  </View>
                  <Pressable
                    style={[styles.buttonPrimary, submitting && styles.buttonDisabled]}
                    onPress={handleSignup}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonPrimaryText}>
                      {submitting ? 'Creating account...' : 'Create Account'}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.buttonGhost}
                    onPress={() => setStep('identifier')}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonGhostText}>Back</Text>
                  </Pressable>
                </View>
              ) : step === 'otp' ? (
                <View style={styles.stack}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Enter 6-digit verification code</Text>
                    <TextInput
                      style={[styles.input, styles.otpInput]}
                      value={otpCode}
                      onChangeText={setOtpCode}
                      placeholder="123456"
                      placeholderTextColor={theme.mutedForeground}
                      keyboardType="number-pad"
                      maxLength={6}
                      editable={!submitting}
                    />
                  </View>
                  <Pressable
                    style={[
                      styles.buttonPrimary,
                      (submitting || otpCode.trim().length < 6) && styles.buttonDisabled,
                    ]}
                    onPress={handleVerifyOtp}
                    disabled={submitting || otpCode.trim().length < 6}
                  >
                    <Text style={styles.buttonPrimaryText}>
                      {submitting ? 'Verifying...' : 'Verify & Sign In'}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.buttonGhost}
                    onPress={() => {
                      setStep('identifier');
                      setOtpCode('');
                    }}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonGhostText}>
                      Use another {otpChannel === 'phone' ? 'phone number' : 'email'}
                    </Text>
                  </Pressable>
                </View>
              ) : step === 'two_factor' ? (
                <View style={styles.stack}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Two-Step Verification Method</Text>
                    <View style={styles.chipWrap}>
                      {twoFactorMethods.map((m) => {
                        const selected = selectedTwoFactorMethod === m;
                        const label =
                          m === 'totp'
                            ? 'Authenticator App'
                            : m === 'phone_otp'
                              ? `Phone OTP${maskedPhone ? ` (${maskedPhone})` : ''}`
                              : m === 'email_otp'
                                ? `Email OTP${maskedEmail ? ` (${maskedEmail})` : ''}`
                                : 'Backup Code';
                        return (
                          <Pressable
                            key={m}
                            style={[styles.chip, selected && styles.chipSelected]}
                            onPress={() => {
                              setSelectedTwoFactorMethod(m);
                              setTwoFactorCode('');
                            }}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {(selectedTwoFactorMethod === 'phone_otp' ||
                    selectedTwoFactorMethod === 'email_otp') && (
                    <Pressable
                      style={styles.buttonOutline}
                      onPress={() =>
                        handleSendTwoStepOtp(
                          selectedTwoFactorMethod === 'phone_otp' ? 'phone' : 'email',
                        )
                      }
                      disabled={submitting}
                    >
                      <Text style={styles.buttonOutlineText}>
                        {twoFactorOtpSentTo
                          ? `Resend Code to ${twoFactorOtpSentTo}`
                          : `Send Code to ${
                              selectedTwoFactorMethod === 'phone_otp'
                                ? maskedPhone || 'Phone'
                                : maskedEmail || 'Email'
                            }`}
                      </Text>
                    </Pressable>
                  )}

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>
                      {selectedTwoFactorMethod === 'backup_code' ? 'Backup Code' : '6-Digit Code'}
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={twoFactorCode}
                      onChangeText={setTwoFactorCode}
                      placeholder={
                        selectedTwoFactorMethod === 'backup_code' ? 'XXXX-XXXX' : '123456'
                      }
                      placeholderTextColor={theme.mutedForeground}
                      autoCapitalize="none"
                      editable={!submitting}
                    />
                  </View>

                  <Pressable
                    style={[styles.buttonPrimary, submitting && styles.buttonDisabled]}
                    onPress={handleVerifyTwoFactor}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonPrimaryText}>
                      {submitting ? 'Verifying...' : 'Verify & Complete Sign In'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.stack}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>6-Digit Reset Code</Text>
                    <TextInput
                      style={styles.input}
                      value={resetCode}
                      onChangeText={setResetCode}
                      placeholder="123456"
                      placeholderTextColor={theme.mutedForeground}
                      keyboardType="number-pad"
                      editable={!submitting}
                    />
                  </View>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>New Password (for {appId})</Text>
                    <TextInput
                      style={styles.input}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="Minimum 8 characters"
                      placeholderTextColor={theme.mutedForeground}
                      secureTextEntry
                      autoCapitalize="none"
                      editable={!submitting}
                    />
                  </View>
                  <Pressable
                    style={[styles.buttonPrimary, submitting && styles.buttonDisabled]}
                    onPress={handleResetPassword}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonPrimaryText}>
                      {submitting ? 'Updating...' : 'Reset Password'}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.buttonGhost}
                    onPress={() => setStep('password')}
                    disabled={submitting}
                  >
                    <Text style={styles.buttonGhostText}>Back to Sign In</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(theme: AllGoAuthTheme) {
  return StyleSheet.create({
    flex: { flex: 1 },
    safeArea: {
      flex: 1,
      backgroundColor: theme.background,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: 20,
    },
    card: {
      width: '100%',
      maxWidth: 440,
      alignSelf: 'center',
      backgroundColor: theme.card,
      borderRadius: theme.radius + 2,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 20,
      gap: 16,
    },
    cardHeader: {
      gap: 6,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardTitle: {
      fontSize: 20,
      fontWeight: '600',
      color: theme.cardForeground,
      letterSpacing: -0.3,
    },
    cardDescription: {
      fontSize: 13,
      color: theme.mutedForeground,
      lineHeight: 18,
    },
    badge: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '600',
      color: theme.cardForeground,
      letterSpacing: 0.5,
    },
    cardContent: {
      gap: 14,
    },
    stack: {
      gap: 12,
    },
    fieldGroup: {
      gap: 6,
    },
    label: {
      fontSize: 13,
      fontWeight: '500',
      color: theme.cardForeground,
    },
    input: {
      height: 44,
      borderRadius: theme.radius - 2,
      borderWidth: 1,
      borderColor: theme.input,
      backgroundColor: theme.background,
      color: theme.foreground,
      paddingHorizontal: 12,
      fontSize: 14,
    },
    otpInput: {
      textAlign: 'center',
      letterSpacing: 6,
      fontSize: 18,
      fontWeight: '600',
    },
    buttonPrimary: {
      height: 44,
      borderRadius: theme.radius - 2,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    buttonPrimaryText: {
      color: theme.primaryForeground,
      fontSize: 14,
      fontWeight: '600',
    },
    buttonOutline: {
      height: 44,
      borderRadius: theme.radius - 2,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.card,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    buttonOutlineText: {
      color: theme.cardForeground,
      fontSize: 14,
      fontWeight: '500',
    },
    buttonGhost: {
      height: 40,
      borderRadius: theme.radius - 2,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
    },
    buttonGhostText: {
      color: theme.mutedForeground,
      fontSize: 13,
      fontWeight: '500',
    },
    buttonDisabled: {
      opacity: 0.55,
    },
    alert: {
      borderRadius: theme.radius - 2,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.muted,
      padding: 12,
    },
    alertText: {
      color: theme.foreground,
      fontSize: 13,
    },
    alertDestructive: {
      borderColor: theme.destructive,
      backgroundColor: theme.destructiveSurface,
    },
    alertDestructiveText: {
      color: theme.destructive,
      fontSize: 13,
    },
    loadingBox: {
      paddingVertical: 28,
      alignItems: 'center',
      gap: 10,
    },
    mutedText: {
      fontSize: 13,
      color: theme.mutedForeground,
    },
    linkText: {
      fontSize: 12,
      color: theme.foreground,
      textDecorationLine: 'underline',
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    separatorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginVertical: 4,
    },
    separatorLine: {
      flex: 1,
      height: 1,
      backgroundColor: theme.border,
    },
    separatorText: {
      fontSize: 11,
      color: theme.mutedForeground,
      fontWeight: '500',
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: theme.card,
    },
    chipSelected: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '500',
      color: theme.cardForeground,
    },
    chipTextSelected: {
      color: theme.primaryForeground,
    },
  });
}
