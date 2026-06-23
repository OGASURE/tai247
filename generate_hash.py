import bcrypt
password = "Ogasure@7383"
salt = bcrypt.gensalt(rounds=10)
hash = bcrypt.hashpw(password.encode(), salt)
print(hash.decode())
