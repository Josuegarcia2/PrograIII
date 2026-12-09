import hashlib
import hmac
import re
from werkzeug.security import generate_password_hash, check_password_hash
from modulos.conexion import Conexion


def _cerrar(cursor, instancia):
    if cursor is not None:
        try:
            cursor.close()
        except Exception:
            pass
    if instancia is not None:
        instancia.desconectar()


def _es_hash_antiguo(valor):
    if not valor or not isinstance(valor, str):
        return False
    return len(valor) == 64 and all(c in "0123456789abcdef" for c in valor.lower())


class CRUDUsuarios:
    def __init__(self, conexion_factory=Conexion):
        self._conexion_factory = conexion_factory

    def _obtener_conexion(self):
        instancia = self._conexion_factory()
        return instancia, instancia.conectar()

    def hash_password(self, password):
        return generate_password_hash(password)

    def _hash_antiguo(self, password):
        return hashlib.sha256(password.encode("utf-8")).hexdigest()

    def _verificar_password(self, password, guardado):
        if not guardado:
            return False, False
        if _es_hash_antiguo(guardado):
            ok = hmac.compare_digest(self._hash_antiguo(password), guardado.lower())
            return ok, ok
        try:
            return check_password_hash(guardado, password), False
        except Exception:
            return False, False

    def registrar_usuario(self, nombre_completo, correo, telefono, password, id_rol=2):
        nombre_limpio = (nombre_completo or "").strip()
        correo_limpio = (correo or "").strip().lower()
        telefono_limpio = (telefono or "").strip()

        if len(nombre_limpio) < 2:
            return False, "Ingresa tu nombre completo."
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", correo_limpio):
            return False, "Correo electrónico no válido."
        if id_rol not in (1, 2):
            id_rol = 2

        instancia, conn = self._obtener_conexion()
        if not conn:
            return False, "Error de conexión a MySQL."

        cursor = None
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT id_usuario FROM usuarios WHERE correo = %s", (correo_limpio,))
            if cursor.fetchone():
                return False, "El correo electrónico ya está registrado."

            partes = nombre_limpio.split(" ", 1)
            nombre = partes[0][:50]
            apellido = (partes[1] if len(partes) > 1 else "")[:50]

            sql = """
                INSERT INTO usuarios (nombre, apellido, correo, telefono, password, id_rol, estado)
                VALUES (%s, %s, %s, %s, %s, %s, 1)
            """
            cursor.execute(
                sql,
                (
                    nombre,
                    apellido,
                    correo_limpio,
                    telefono_limpio[:20],
                    self.hash_password(password),
                    id_rol,
                ),
            )
            conn.commit()
            return True, "Registro exitoso"
        except Exception as e:
            conn.rollback()
            print(f"Error al registrar usuario: {e}")
            return False, "No se pudo completar el registro."
        finally:
            _cerrar(cursor, instancia)

    def autenticar_usuario(self, correo, password):
        correo_limpio = (correo or "").strip().lower()
        if not correo_limpio or not password:
            return None, "Correo o contraseña incorrectos."

        instancia, conn = self._obtener_conexion()
        if not conn:
            return None, "Error de conexión."

        cursor = None
        try:
            cursor = conn.cursor(dictionary=True)
            cursor.execute(
                "SELECT id_usuario, nombre, apellido, correo, password, id_rol, estado "
                "FROM usuarios WHERE correo = %s",
                (correo_limpio,),
            )
            usuario = cursor.fetchone()
            if not usuario:
                return None, "Correo o contraseña incorrectos."

            ok, migrar = self._verificar_password(password, usuario["password"])
            if not ok:
                return None, "Correo o contraseña incorrectos."

            if usuario["estado"] == 0:
                return None, "Tu cuenta está inactiva."

            if migrar:
                try:
                    cursor.execute(
                        "UPDATE usuarios SET password = %s WHERE id_usuario = %s",
                        (self.hash_password(password), usuario["id_usuario"]),
                    )
                    conn.commit()
                except Exception as e:
                    conn.rollback()
                    print(f"No se pudo migrar el hash de la contraseña: {e}")

            usuario.pop("password", None)
            return usuario, "OK"
        except Exception as e:
            print(f"Error al autenticar: {e}")
            return None, "Error interno al iniciar sesión."
        finally:
            _cerrar(cursor, instancia)

    def obtener_todos_usuarios(self):
        instancia, conn = self._obtener_conexion()
        if not conn:
            return []
        cursor = None
        try:
            cursor = conn.cursor(dictionary=True)
            cursor.execute(
                "SELECT u.id_usuario, u.nombre, u.apellido, u.correo, u.telefono, "
                "u.id_rol, r.nombre_rol AS rol, u.estado "
                "FROM usuarios u "
                "JOIN roles r ON r.id_rol = u.id_rol "
                "ORDER BY u.id_usuario"
            )
            return cursor.fetchall()
        except Exception as e:
            print("Error al obtener usuarios:", e)
            return []
        finally:
            _cerrar(cursor, instancia)

    def actualizar_rol_usuario(self, id_usuario, nuevo_rol):
        if nuevo_rol not in (1, 2):
            return False, "Rol no válido."
        instancia, conn = self._obtener_conexion()
        if not conn:
            return False, "Error de conexión."
        cursor = None
        try:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE usuarios SET id_rol = %s WHERE id_usuario = %s",
                (nuevo_rol, id_usuario),
            )
            if cursor.rowcount == 0:
                conn.rollback()
                return False, "Usuario no encontrado."
            conn.commit()
            return True, "Rol actualizado con éxito."
        except Exception as e:
            conn.rollback()
            print(f"Error al actualizar rol: {e}")
            return False, "No se pudo actualizar el rol."
        finally:
            _cerrar(cursor, instancia)

    def cambiar_estado_usuario(self, id_usuario, estado):
        if estado not in (0, 1):
            return False, "Estado no válido."
        instancia, conn = self._obtener_conexion()
        if not conn:
            return False, "Error de conexión."
        cursor = None
        try:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE usuarios SET estado = %s WHERE id_usuario = %s",
                (estado, id_usuario),
            )
            if cursor.rowcount == 0:
                conn.rollback()
                return False, "Usuario no encontrado."
            conn.commit()
            return True, "Usuario activado." if estado == 1 else "Usuario desactivado."
        except Exception as e:
            conn.rollback()
            print(f"Error al cambiar estado de usuario: {e}")
            return False, "No se pudo cambiar el estado."
        finally:
            _cerrar(cursor, instancia)