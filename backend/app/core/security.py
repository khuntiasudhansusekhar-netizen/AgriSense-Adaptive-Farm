"""Argon2id password hashing utilities using pwdlib[argon2].

Reusable for Task 3.2 (registration) and Task 3.3 (login verification).
Never stores, logs, or compares plaintext passwords directly.
"""

from pwdlib import PasswordHash

# OWASP-recommended Argon2id configuration managed by pwdlib.
_password_hasher = PasswordHash.recommended()


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id with a unique random salt."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored Argon2id hash."""
    return _password_hasher.verify(plain_password, password_hash)
