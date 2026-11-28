from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, VerifyMismatchError

_hasher = PasswordHasher()
# Precomputed valid Argon2id hash used to equalize timing when a login email does not exist
DUMMY_PASSWORD_HASH = _hasher.hash("mintline-dummy-timing-equalizer-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, candidate: str) -> bool:
    try:
        return _hasher.verify(password_hash, candidate)
    except (VerifyMismatchError, VerificationError):
        return False
