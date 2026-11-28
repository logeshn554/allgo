import 'package:flutter/material.dart';
import 'package:shadcn_ui/shadcn_ui.dart';

import '../models/auth_policy.dart';

/// Reusable shadcn-styled authentication screen for all AllGo Flutter apps
/// (`customer_mobile`, `merchant_mobile`, `partner_mobile`, `hub_mobile`).
class AllGoAuthScreen extends StatefulWidget {
  final String appId;
  final String title;
  final Future<AppAuthPolicyResponse> Function(String appId) fetchPolicy;
  final Future<Map<String, dynamic>> Function(String identifier) onLookup;
  final Future<void> Function(String phone) onSendPhoneOtp;
  final Future<Map<String, dynamic>> Function(String phone, String code) onVerifyPhoneOtp;
  final Future<Map<String, dynamic>> Function(String identifier, String password) onLoginPassword;
  final Future<void> Function(String email)? onSendEmailOtp;
  final Future<Map<String, dynamic>> Function(String email, String code)? onVerifyEmailOtp;
  final Future<void> Function(String twoFactorToken, String channel)? onSendTwoStepOtp;
  final Future<Map<String, dynamic>> Function(
    String twoFactorToken,
    String code,
    String method,
  )? onVerifyTwoFactor;
  final Future<void> Function(String providerSlug)? onOAuthPressed;
  final void Function(Map<String, dynamic> sessionResult) onAuthenticated;

  const AllGoAuthScreen({
    super.key,
    required this.appId,
    this.title = 'Sign in to AllGo',
    required this.fetchPolicy,
    required this.onLookup,
    required this.onSendPhoneOtp,
    required this.onVerifyPhoneOtp,
    required this.onLoginPassword,
    this.onSendEmailOtp,
    this.onVerifyEmailOtp,
    this.onSendTwoStepOtp,
    this.onVerifyTwoFactor,
    this.onOAuthPressed,
    required this.onAuthenticated,
  });

  @override
  State<AllGoAuthScreen> createState() => _AllGoAuthScreenState();
}

class _AllGoAuthScreenState extends State<AllGoAuthScreen> {
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  final _twoFactorCtrl = TextEditingController();

  AppAuthPolicyResponse? _policy;
  bool _loading = true;
  bool _submitting = false;
  String? _error;
  String _step = 'identifier'; // identifier | password | otp | two_factor
  String _otpChannel = 'phone';
  String _twoFactorToken = '';
  List<String> _twoFactorMethods = ['totp'];
  String _selectedTwoFactorMethod = 'totp';

  @override
  void initState() {
    super.initState();
    _loadPolicy();
  }

  Future<void> _loadPolicy() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final policy = await widget.fetchPolicy(widget.appId);
      if (mounted) {
        setState(() {
          _policy = policy;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  void _handleSession(Map<String, dynamic> res) {
    if (res['requiresTwoFactor'] == true && res['twoFactorToken'] != null) {
      final methods = ((res['methods'] as List?) ?? ['totp'])
          .map((e) => e.toString())
          .toList();
      setState(() {
        _twoFactorToken = res['twoFactorToken'].toString();
        _twoFactorMethods = methods;
        _selectedTwoFactorMethod =
            (res['preferredMethod'] as String?) ?? methods.first;
        _twoFactorCtrl.clear();
        _step = 'two_factor';
      });
      return;
    }
    widget.onAuthenticated(res);
  }

  Future<void> _submitIdentifier() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final lookup = await widget.onLookup(_identifierCtrl.text.trim());
      final type = (lookup['identifierType'] as String?) ?? 'phone';
      final normalized =
          (lookup['normalizedIdentifier'] as String?) ?? _identifierCtrl.text.trim();
      final available = (lookup['availableMethods'] as Map<String, dynamic>?) ?? {};
      _identifierCtrl.text = normalized;

      if (type == 'phone') {
        if (available['phoneOtp'] == true && available['password'] != true) {
          await widget.onSendPhoneOtp(normalized);
          setState(() {
            _otpChannel = 'phone';
            _otpCtrl.clear();
            _step = 'otp';
          });
        } else {
          setState(() => _step = 'password');
        }
      } else {
        if (available['password'] == true) {
          setState(() => _step = 'password');
        } else if (available['emailOtp'] == true && widget.onSendEmailOtp != null) {
          await widget.onSendEmailOtp!(normalized);
          setState(() {
            _otpChannel = 'email';
            _otpCtrl.clear();
            _step = 'otp';
          });
        }
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _submitPassword() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await widget.onLoginPassword(
        _identifierCtrl.text.trim(),
        _passwordCtrl.text,
      );
      _handleSession(res);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _submitOtp() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = _otpChannel == 'phone'
          ? await widget.onVerifyPhoneOtp(
              _identifierCtrl.text.trim(),
              _otpCtrl.text.trim(),
            )
          : await widget.onVerifyEmailOtp!(
              _identifierCtrl.text.trim(),
              _otpCtrl.text.trim(),
            );
      _handleSession(res);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _submitTwoFactor() async {
    if (widget.onVerifyTwoFactor == null) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await widget.onVerifyTwoFactor!(
        _twoFactorToken,
        _twoFactorCtrl.text.trim(),
        _selectedTwoFactorMethod,
      );
      _handleSession(res);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    _otpCtrl.dispose();
    _twoFactorCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: ShadCard(
                title: Text(widget.title),
                description: Text('App: ${widget.appId.toUpperCase()}'),
                child: Padding(
                  padding: const EdgeInsets.only(top: 16),
                  child: _loading
                      ? const Center(child: CircularProgressIndicator())
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if (_error != null) ...[
                              ShadAlert.destructive(
                                title: const Text('Authentication Error'),
                                description: Text(_error!),
                              ),
                              const SizedBox(height: 12),
                            ],
                            if (_step == 'identifier') ...[
                              ShadInput(
                                controller: _identifierCtrl,
                              ),
                              const SizedBox(height: 12),
                              ShadButton(
                                onPressed: _submitting ? null : _submitIdentifier,
                                child: Text(_submitting ? 'Please wait...' : 'Continue'),
                              ),
                              if (_policy?.methods.oauth == true &&
                                  (_policy?.oauthProviders.isNotEmpty ?? false) &&
                                  widget.onOAuthPressed != null) ...[
                                const SizedBox(height: 16),
                                for (final p in _policy!.oauthProviders)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: ShadButton.outline(
                                      onPressed: () => widget.onOAuthPressed!(p.slug),
                                      child: Text('Continue with ${p.displayName}'),
                                    ),
                                  ),
                              ],
                            ] else if (_step == 'password') ...[
                              ShadInput(
                                controller: _passwordCtrl,
                                obscureText: true,
                                placeholder: const Text('Password'),
                              ),
                              const SizedBox(height: 12),
                              ShadButton(
                                onPressed: _submitting ? null : _submitPassword,
                                child: Text(_submitting ? 'Signing in...' : 'Sign In'),
                              ),
                              ShadButton.ghost(
                                onPressed: () => setState(() => _step = 'identifier'),
                                child: const Text('Back'),
                              ),
                            ] else if (_step == 'otp') ...[
                              ShadInput(
                                controller: _otpCtrl,
                                keyboardType: TextInputType.number,
                                placeholder: const Text('6-digit OTP'),
                              ),
                              const SizedBox(height: 12),
                              ShadButton(
                                onPressed: _submitting ? null : _submitOtp,
                                child: Text(_submitting ? 'Verifying...' : 'Verify OTP'),
                              ),
                              ShadButton.ghost(
                                onPressed: () => setState(() => _step = 'identifier'),
                                child: const Text('Back'),
                              ),
                            ] else ...[
                              Wrap(
                                spacing: 8,
                                children: _twoFactorMethods
                                    .map(
                                      (m) => ChoiceChip(
                                        label: Text(m),
                                        selected: _selectedTwoFactorMethod == m,
                                        onSelected: (_) => setState(
                                          () => _selectedTwoFactorMethod = m,
                                        ),
                                      ),
                                    )
                                    .toList(),
                              ),
                              const SizedBox(height: 12),
                              if ((_selectedTwoFactorMethod == 'phone_otp' ||
                                      _selectedTwoFactorMethod == 'email_otp') &&
                                  widget.onSendTwoStepOtp != null) ...[
                                ShadButton.outline(
                                  onPressed: _submitting
                                      ? null
                                      : () => widget.onSendTwoStepOtp!(
                                            _twoFactorToken,
                                            _selectedTwoFactorMethod == 'phone_otp'
                                                ? 'phone'
                                                : 'email',
                                          ),
                                  child: const Text('Send Two-Step OTP'),
                                ),
                                const SizedBox(height: 8),
                              ],
                              ShadInput(
                                controller: _twoFactorCtrl,
                                placeholder: const Text('Verification Code'),
                              ),
                              const SizedBox(height: 12),
                              ShadButton(
                                onPressed: _submitting ? null : _submitTwoFactor,
                                child: Text(_submitting ? 'Verifying...' : 'Verify'),
                              ),
                            ],
                          ],
                        ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
