class AuthMethodsPolicy {
  final bool phoneEnabled;
  final bool emailEnabled;
  final bool passwordEnabled;
  final bool otpEnabled;
  final bool phoneOtp;
  final bool emailPassword;
  final bool emailOtp;
  final bool phonePassword;
  final bool oauth;
  final bool allowSelfSignup;
  final String twoFactorPolicy;
  final List<String> twoStepMethods;

  const AuthMethodsPolicy({
    required this.phoneEnabled,
    required this.emailEnabled,
    required this.passwordEnabled,
    required this.otpEnabled,
    required this.phoneOtp,
    required this.emailPassword,
    required this.emailOtp,
    required this.phonePassword,
    required this.oauth,
    required this.allowSelfSignup,
    required this.twoFactorPolicy,
    required this.twoStepMethods,
  });

  factory AuthMethodsPolicy.fromJson(Map<String, dynamic> json) {
    return AuthMethodsPolicy(
      phoneEnabled: json['phoneEnabled'] == true || json['phoneOtp'] == true,
      emailEnabled: json['emailEnabled'] == true ||
          json['emailPassword'] == true ||
          json['emailOtp'] == true,
      passwordEnabled:
          json['passwordEnabled'] == true || json['emailPassword'] == true,
      otpEnabled: json['otpEnabled'] == true ||
          json['phoneOtp'] == true ||
          json['emailOtp'] == true,
      phoneOtp: json['phoneOtp'] == true,
      emailPassword: json['emailPassword'] == true,
      emailOtp: json['emailOtp'] == true,
      phonePassword: json['phonePassword'] == true,
      oauth: json['oauth'] == true,
      allowSelfSignup: json['allowSelfSignup'] != false,
      twoFactorPolicy: (json['twoFactorPolicy'] as String?) ?? 'OPTIONAL',
      twoStepMethods: ((json['twoStepMethods'] as List?) ?? ['totp', 'phone_otp', 'email_otp'])
          .map((e) => e.toString())
          .toList(),
    );
  }
}

class PublicOAuthProvider {
  final String slug;
  final String displayName;
  final String providerType;
  final bool configured;

  const PublicOAuthProvider({
    required this.slug,
    required this.displayName,
    required this.providerType,
    required this.configured,
  });

  factory PublicOAuthProvider.fromJson(Map<String, dynamic> json) {
    return PublicOAuthProvider(
      slug: (json['slug'] as String?) ?? '',
      displayName: (json['displayName'] as String?) ?? '',
      providerType: (json['providerType'] as String?) ?? 'OAUTH2',
      configured: json['configured'] == true,
    );
  }
}

class AppAuthPolicyResponse {
  final String appId;
  final AuthMethodsPolicy methods;
  final List<PublicOAuthProvider> oauthProviders;

  const AppAuthPolicyResponse({
    required this.appId,
    required this.methods,
    required this.oauthProviders,
  });

  factory AppAuthPolicyResponse.fromJson(Map<String, dynamic> json) {
    final methodsJson = (json['methods'] as Map<String, dynamic>?) ?? {};
    final providersList = (json['oauthProviders'] as List?) ?? [];
    return AppAuthPolicyResponse(
      appId: (json['appId'] as String?) ?? 'default',
      methods: AuthMethodsPolicy.fromJson(methodsJson),
      oauthProviders: providersList
          .whereType<Map<String, dynamic>>()
          .map(PublicOAuthProvider.fromJson)
          .toList(),
    );
  }
}
