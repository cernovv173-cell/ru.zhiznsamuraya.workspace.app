import CryptoKit
import Foundation
import LocalAuthentication
import Security

final class AppLockStore {
    enum StoreError: Error {
        case invalidPIN
        case secureStorageUnavailable
        case keychain(OSStatus)
    }

    private let defaults = UserDefaults.standard
    private let service = Bundle.main.bundleIdentifier ?? "ru.zhiznsamuraya.workspace"
    private let pinKeyAccount = "device-pin-hmac-key-v1"
    private let biometricAccount = "biometric-unlock-token-v1"
    private let saltKey = "samurai.app-lock.pin-salt"
    private let verifierKey = "samurai.app-lock.pin-verifier"
    private let biometricEnabledKey = "samurai.app-lock.biometric-enabled"
    private let failedAttemptsKey = "samurai.app-lock.failed-attempts"
    private let lockoutUntilKey = "samurai.app-lock.lockout-until"
    private let firstLockout: TimeInterval = 30
    private let maxLockout: TimeInterval = 15 * 60

    var hasPIN: Bool {
        defaults.data(forKey: saltKey) != nil && defaults.data(forKey: verifierKey) != nil
    }

    var isBiometricEnabled: Bool {
        defaults.bool(forKey: biometricEnabledKey)
    }

    var lockoutRemaining: TimeInterval {
        max(0, defaults.double(forKey: lockoutUntilKey) - Date().timeIntervalSince1970)
    }

    var biometricName: String {
        let context = LAContext()
        _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        switch context.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        default: return "биометрия"
        }
    }

    func canUseBiometrics() -> Bool {
        let context = LAContext()
        return context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
    }

    func setPIN(_ pin: String) throws {
        guard pin.range(of: "^[0-9]{6}$", options: .regularExpression) != nil else {
            throw StoreError.invalidPIN
        }
        let salt = try randomData(count: 32)
        let key: Data
        if let stored = try readUnprotectedItem(account: pinKeyAccount) {
            key = stored
        } else {
            key = try randomData(count: 32)
            try replaceItem(data: key, account: pinKeyAccount)
        }
        let verifier = pinVerifier(pin: pin, salt: salt, key: key)
        defaults.set(salt, forKey: saltKey)
        defaults.set(verifier, forKey: verifierKey)
        defaults.set(false, forKey: biometricEnabledKey)
        defaults.set(0, forKey: failedAttemptsKey)
        defaults.removeObject(forKey: lockoutUntilKey)
    }

    func verifyPIN(_ pin: String) throws -> Bool {
        guard lockoutRemaining == 0, hasPIN,
              let salt = defaults.data(forKey: saltKey),
              let expected = defaults.data(forKey: verifierKey),
              let key = try readUnprotectedItem(account: pinKeyAccount) else {
            return false
        }
        let actual = pinVerifier(pin: pin, salt: salt, key: key)
        if constantTimeEqual(expected, actual) {
            defaults.set(0, forKey: failedAttemptsKey)
            defaults.removeObject(forKey: lockoutUntilKey)
            return true
        }

        let failures = defaults.integer(forKey: failedAttemptsKey) + 1
        defaults.set(failures, forKey: failedAttemptsKey)
        if failures % 5 == 0 {
            let level = min(5, failures / 5 - 1)
            let duration = min(maxLockout, firstLockout * pow(2, Double(level)))
            defaults.set(Date().timeIntervalSince1970 + duration, forKey: lockoutUntilKey)
        }
        return false
    }

    func enableBiometrics() throws {
        var accessError: Unmanaged<CFError>?
        guard let access = SecAccessControlCreateWithFlags(
            kCFAllocatorDefault,
            kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
            .biometryCurrentSet,
            &accessError
        ) else {
            if let accessError { _ = accessError.takeRetainedValue() }
            throw StoreError.secureStorageUnavailable
        }
        try replaceItem(data: randomData(count: 32), account: biometricAccount, accessControl: access)
        defaults.set(true, forKey: biometricEnabledKey)
    }

    func enrollBiometrically(completion: @escaping (Bool, String?) -> Void) {
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) else {
            completion(false, "Биометрия недоступна. Продолжите вход по PIN-коду.")
            return
        }
        context.evaluatePolicy(
            .deviceOwnerAuthenticationWithBiometrics,
            localizedReason: "Включить биометрический вход в рабочую зону"
        ) { [weak self] succeeded, error in
            guard let self else { return }
            if succeeded {
                do {
                    try self.enableBiometrics()
                    DispatchQueue.main.async { completion(true, nil) }
                } catch {
                    DispatchQueue.main.async {
                        completion(false, "Не удалось сохранить биометрическую настройку. Войдите по PIN-коду.")
                    }
                }
            } else {
                DispatchQueue.main.async {
                    completion(false, error?.localizedDescription ?? "Не удалось подтвердить личность. Введите PIN-код.")
                }
            }
        }
    }

    func authenticateBiometrically(completion: @escaping (Bool, String?) -> Void) {
        guard isBiometricEnabled else {
            completion(false, "Биометрический вход не включён. Войдите по PIN-коду.")
            return
        }
        let context = LAContext()
        context.localizedCancelTitle = "Использовать PIN"
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) else {
            completion(false, "Биометрия недоступна. Войдите по PIN-коду.")
            return
        }
        context.evaluatePolicy(
            .deviceOwnerAuthenticationWithBiometrics,
            localizedReason: "Открыть рабочую зону «Жизнь самурая»"
        ) { [weak self] succeeded, error in
            guard let self else { return }
            if succeeded {
                var query = self.baseQuery(account: self.biometricAccount)
                query[kSecReturnData as String] = true
                query[kSecMatchLimit as String] = kSecMatchLimitOne
                query[kSecUseAuthenticationContext as String] = context
                query[kSecUseOperationPrompt as String] = "Подтвердите вход в рабочую зону"
                var result: CFTypeRef?
                let status = SecItemCopyMatching(query as CFDictionary, &result)
                let valid = status == errSecSuccess && (result as? Data)?.count == 32
                DispatchQueue.main.async {
                    if !valid {
                        self.disableBiometrics()
                        completion(false, "Набор Face ID или Touch ID изменился. Войдите по PIN и включите биометрию заново.")
                    } else {
                        completion(true, nil)
                    }
                }
            } else {
                DispatchQueue.main.async {
                    completion(false, error?.localizedDescription ?? "Не удалось подтвердить личность. Введите PIN-код.")
                }
            }
        }
    }

    func clear() throws {
        for key in [saltKey, verifierKey, biometricEnabledKey, failedAttemptsKey, lockoutUntilKey] {
            defaults.removeObject(forKey: key)
        }
        guard defaults.synchronize() else { throw StoreError.secureStorageUnavailable }
        try deleteItem(account: pinKeyAccount)
        try deleteItem(account: biometricAccount)
    }

    private func pinVerifier(pin: String, salt: Data, key: Data) -> Data {
        var message = Data("life-samurai-app-lock-v1".utf8)
        message.append(salt)
        message.append(Data(pin.utf8))
        let symmetricKey = SymmetricKey(data: key)
        return Data(HMAC<SHA256>.authenticationCode(for: message, using: symmetricKey))
    }

    private func constantTimeEqual(_ left: Data, _ right: Data) -> Bool {
        guard left.count == right.count else { return false }
        var difference: UInt8 = 0
        for index in left.indices { difference |= left[index] ^ right[index] }
        return difference == 0
    }

    private func randomData(count: Int) throws -> Data {
        guard count > 0 else { return Data() }
        var bytes = [UInt8](repeating: 0, count: count)
        let status: OSStatus = bytes.withUnsafeMutableBytes { buffer in
            guard let baseAddress = buffer.baseAddress else { return errSecParam }
            return SecRandomCopyBytes(kSecRandomDefault, count, baseAddress)
        }
        guard status == errSecSuccess else { throw StoreError.keychain(status) }
        return Data(bytes)
    }

    private func baseQuery(account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    private func readUnprotectedItem(account: String) throws -> Data? {
        var query = baseQuery(account: account)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess else { throw StoreError.keychain(status) }
        return result as? Data
    }

    private func replaceItem(data: Data, account: String, accessControl: SecAccessControl? = nil) throws {
        try deleteItem(account: account)
        var query = baseQuery(account: account)
        query[kSecValueData as String] = data
        if let accessControl {
            query[kSecAttrAccessControl as String] = accessControl
        } else {
            query[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        }
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else { throw StoreError.keychain(status) }
    }

    private func deleteItem(account: String) throws {
        let status = SecItemDelete(baseQuery(account: account) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw StoreError.keychain(status)
        }
    }

    private func disableBiometrics() {
        defaults.set(false, forKey: biometricEnabledKey)
        try? deleteItem(account: biometricAccount)
    }
}
