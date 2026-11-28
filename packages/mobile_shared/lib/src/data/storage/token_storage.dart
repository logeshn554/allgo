import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../models/auth_tokens.dart';

abstract class TokenStorage {
  Future<void> saveTokens(AuthTokens tokens);
  Future<String?> getAccessToken();
  Future<String?> getRefreshToken();
  Future<String> getOrCreateDeviceId();
  Future<void> clearTokens();
}

class SecureTokenStorage implements TokenStorage {
  final FlutterSecureStorage _storage;
  static const _keyAccessToken = 'allgo_access_token';
  static const _keyRefreshToken = 'allgo_refresh_token';
  static const _keyDeviceId = 'allgo_device_id';

  // In-memory fallback if platform secure storage is not accessible
  final Map<String, String> _inMemoryFallback = {};

  SecureTokenStorage([FlutterSecureStorage? storage])
      : _storage = storage ?? const FlutterSecureStorage();

  @override
  Future<void> saveTokens(AuthTokens tokens) async {
    try {
      await _storage.write(key: _keyAccessToken, value: tokens.accessToken);
      await _storage.write(key: _keyRefreshToken, value: tokens.refreshToken);
    } catch (_) {
      _inMemoryFallback[_keyAccessToken] = tokens.accessToken;
      _inMemoryFallback[_keyRefreshToken] = tokens.refreshToken;
    }
  }

  @override
  Future<String?> getAccessToken() async {
    try {
      return await _storage.read(key: _keyAccessToken);
    } catch (_) {
      return _inMemoryFallback[_keyAccessToken];
    }
  }

  @override
  Future<String?> getRefreshToken() async {
    try {
      return await _storage.read(key: _keyRefreshToken);
    } catch (_) {
      return _inMemoryFallback[_keyRefreshToken];
    }
  }

  @override
  Future<String> getOrCreateDeviceId() async {
    try {
      final existing = await _storage.read(key: _keyDeviceId);
      if (existing != null && existing.trim().isNotEmpty) {
        return existing.trim();
      }
    } catch (_) {
      final existing = _inMemoryFallback[_keyDeviceId];
      if (existing != null && existing.trim().isNotEmpty) {
        return existing.trim();
      }
    }

    final rand = Random.secure();
    final bytes = List<int>.generate(16, (_) => rand.nextInt(256));
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    final generated = 'mob_$hex';

    try {
      await _storage.write(key: _keyDeviceId, value: generated);
    } catch (_) {
      _inMemoryFallback[_keyDeviceId] = generated;
    }
    return generated;
  }

  @override
  Future<void> clearTokens() async {
    try {
      await _storage.delete(key: _keyAccessToken);
      await _storage.delete(key: _keyRefreshToken);
    } catch (_) {
      _inMemoryFallback.clear();
    }
  }
}
