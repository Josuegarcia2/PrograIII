const API_URL = "/api";
const IMG_POR_DEFECTO = "/static/img/hero_pastelitos.jpg";
const ENVIO_FIJO = 2.5;

let productosCache = [];
let categoriasCache = [];
let estadosPedidoCache = [];
let pedidosAdminCache = [];
let usuariosAdminCache = [];
let categoriaActiva = "todos";
let carrito = JSON.parse(localStorage.getItem("carrito_abuela") || "[]");
let modalAvisoInstancia = null;

function escapeHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function rutaImagen(producto) {
  const img = producto?.imagen || producto?.imagen_url;
  if (!img) return IMG_POR_DEFECTO;
  if (/^https?:\/\//.test(img) || img.startsWith("/")) return img;
  return `/static/${img}`;
}

function guardarCarrito() {
  localStorage.setItem("carrito_abuela", JSON.stringify(carrito));
  renderizarCarrito();
}

function obtenerModalAviso() {
  const el = document.getElementById("modalAvisoAbuela");
  if (!el || typeof bootstrap === "undefined") return null;
  if (!modalAvisoInstancia) {
    modalAvisoInstancia = bootstrap.Modal.getOrCreateInstance(el);
  }
  return modalAvisoInstancia;
}

function mostrarAviso(mensaje, titulo = "Pastelitos de la Abuela") {
  const modal = obtenerModalAviso();
  const tituloEl = document.getElementById("modal-aviso-titulo");
  const msgEl = document.getElementById("modal-aviso-mensaje");
  const accionesEl = document.getElementById("modal-aviso-acciones");

  if (!modal || !msgEl || !accionesEl) {
    console.log(`${titulo}: ${mensaje}`);
    return;
  }

  if (tituloEl) {
    tituloEl.innerHTML = `<i class="fa-solid fa-circle-info text-warning me-2"></i>${escapeHtml(titulo)}`;
  }
  msgEl.textContent = mensaje;
  accionesEl.innerHTML = `
    <button type="button" class="btn btn-naranja rounded-pill px-4" data-bs-dismiss="modal">
      Entendido
    </button>
  `;
  modal.show();
}

function confirmarAccion(mensaje, textoConfirmar = "Confirmar", titulo = "Confirmación") {
  return new Promise((resolve) => {
    const modal = obtenerModalAviso();
    const el = document.getElementById("modalAvisoAbuela");
    const tituloEl = document.getElementById("modal-aviso-titulo");
    const msgEl = document.getElementById("modal-aviso-mensaje");
    const accionesEl = document.getElementById("modal-aviso-acciones");

    if (!modal || !el || !msgEl || !accionesEl) {
      resolve(true);
      return;
    }

    let resuelto = false;
    const finalizar = (valor) => {
      if (resuelto) return;
      resuelto = true;
      resolve(valor);
    };

    if (tituloEl) {
      tituloEl.innerHTML = `<i class="fa-solid fa-shield-check text-warning me-2"></i>${escapeHtml(titulo)}`;
    }
    msgEl.textContent = mensaje;
    accionesEl.innerHTML = `
      <button type="button" class="btn btn-outline-secondary rounded-pill px-4" id="btn-modal-cancelar" data-bs-dismiss="modal">
        Cancelar
      </button>
      <button type="button" class="btn btn-naranja rounded-pill px-4" id="btn-modal-confirmar">
        ${escapeHtml(textoConfirmar)}
      </button>
    `;

    const btnConfirmar = document.getElementById("btn-modal-confirmar");
    const btnCancelar = document.getElementById("btn-modal-cancelar");

    const onHidden = () => {
      el.removeEventListener("hidden.bs.modal", onHidden);
      finalizar(false);
    };

    el.addEventListener("hidden.bs.modal", onHidden);

    btnCancelar?.addEventListener("click", () => {
      finalizar(false);
    });

    btnConfirmar?.addEventListener("click", () => {
      el.removeEventListener("hidden.bs.modal", onHidden);
      finalizar(true);
      modal.hide();
    });

    modal.show();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  configurarAuth();
  configurarChatIA();
  configurarLogout();

  if (window.location.hash === "#registro") {
    const regTab = document.getElementById("register-tab");
    if (regTab) new bootstrap.Tab(regTab).show();
  }

  if (document.getElementById("contenedor-productos")) {
    cargarCategoriasFiltro();
    cargarProductosTienda("contenedor-productos", false);
    configurarBuscadorCatalogo();
  }

  if (document.getElementById("contenedor-productos-cliente")) {
    cargarCategoriasFiltro();
    cargarProductosTienda("contenedor-productos-cliente", true);
    configurarBuscadorCatalogo();
    renderizarCarrito();
    configurarUbicacionCheckout();
    configurarMetodoPagoTransferencia();
    configurarCheckout();
    cargarMisPedidos();
  }

  if (document.getElementById("tabla-productos-admin") || document.getElementById("stat-pedidos-hoy")) {
    cargarEstadisticasAdmin();
    cargarCategoriasSelectAdmin();
    cargarProductosAdmin();
    configurarFormProductoAdmin();
  }
});

/* ---------------- AUTH & VALIDACIONES ---------------- */
function configurarAuth() {
  const goToRegister = document.getElementById("goToRegister");
  const goToLogin = document.getElementById("goToLogin");
  const registerTab = document.getElementById("register-tab");
  const loginTab = document.getElementById("login-tab");

  if (goToRegister && registerTab) {
    goToRegister.addEventListener("click", (e) => {
      e.preventDefault();
      new bootstrap.Tab(registerTab).show();
    });
  }
  if (goToLogin && loginTab) {
    goToLogin.addEventListener("click", (e) => {
      e.preventDefault();
      new bootstrap.Tab(loginTab).show();
    });
  }

  document.querySelectorAll(".btn-toggle-password").forEach((btn) => {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      const targetId = this.getAttribute("data-target");
      const input = document.getElementById(targetId);
      const icon = this.querySelector("i");
      if (!input || !icon) return;
      if (input.type === "password") {
        input.type = "text";
        icon.classList.replace("fa-eye", "fa-eye-slash");
      } else {
        input.type = "password";
        icon.classList.replace("fa-eye-slash", "fa-eye");
      }
    });
  });

  const regPassInput = document.getElementById("reg_password");
  if (regPassInput) {
    regPassInput.addEventListener("input", function () {
      const val = this.value;
      actualizarRequisito("req-length", val.length >= 8, "Mínimo 8 caracteres");
      actualizarRequisito("req-uppercase", /[A-Z]/.test(val), "Una mayúscula");
      actualizarRequisito("req-lowercase", /[a-z]/.test(val), "Una minúscula");
      actualizarRequisito("req-number", /[0-9]/.test(val), "Un número");
      actualizarRequisito("req-special", /[^A-Za-z0-9]/.test(val), "Un símbolo (!@#$...)");
    });
  }

  const formRegister = document.getElementById("form-register");
  if (formRegister) {
    formRegister.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nombre = formRegister.querySelector('input[name="nombre"]')?.value.trim() || "";
      const correo = formRegister.querySelector('input[name="correo"]')?.value.trim() || "";
      const telefono = formRegister.querySelector('input[name="telefono"]')?.value.trim() || "";
      const password = formRegister.querySelector('input[name="password"]')?.value || "";
      const confirm = formRegister.querySelector('input[name="confirm_password"]')?.value || "";

      if (!nombre || !correo || !telefono || !password) {
        mostrarAviso("Completa todos los campos obligatorios.", "Registro incompleto");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        mostrarAviso("Ingresa un correo electrónico válido.", "Correo no válido");
        return;
      }
      if (password !== confirm) {
        mostrarAviso("Las contraseñas no coinciden.", "Validación de contraseña");
        return;
      }

      try {
        const res = await fetch(`${API_URL}/registro`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, correo, telefono, password }),
        });
        const data = await res.json();
        if (data.ok) {
          window.location.assign(data.redirect || "/cliente.html");
        } else {
          mostrarAviso(data.mensaje || "No se pudo completar el registro.", "Error de registro");
        }
      } catch (err) {
        console.error(err);
        mostrarAviso("Error de conexión con el servidor.", "Error de conexión");
      }
    });
  }

  const formLogin = document.getElementById("form-login");
  if (formLogin) {
    formLogin.addEventListener("submit", async (e) => {
      e.preventDefault();
      const correo = formLogin.querySelector('input[name="correo"]')?.value.trim() || "";
      const password = formLogin.querySelector('input[name="password"]')?.value || "";
      if (!correo || !password) {
        mostrarAviso("Ingresa tu correo y contraseña.", "Inicio de sesión");
        return;
      }

      try {
        const res = await fetch(`${API_URL}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ correo, password }),
        });
        const data = await res.json();
        if (data.ok) {
          window.location.assign(data.redirect || "/cliente.html");
        } else {
          mostrarAviso(data.mensaje || "Credenciales incorrectas.", "Error al iniciar sesión");
        }
      } catch (err) {
        console.error(err);
        mostrarAviso("Error de conexión con el servidor.", "Error de conexión");
      }
    });
  }
}

function actualizarRequisito(id, ok, texto) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = ok ? "text-success fw-semibold" : "text-muted";
  el.textContent = (ok ? "✔ " : "✖ ") + texto;
}

function configurarLogout() {
  const btn = document.getElementById("btn-logout");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    try {
      await fetch(`${API_URL}/logout`, { method: "POST" });
    } catch (_) {}
    localStorage.removeItem("carrito_abuela");
    window.location.assign("/");
  });
}

/* ---------------- CATÁLOGO Y CARRITO ---------------- */
function obtenerContenedorCatalogoActual() {
  if (document.getElementById("contenedor-productos-cliente")) {
    return { id: "contenedor-productos-cliente", permitirCarrito: true };
  }
  if (document.getElementById("contenedor-productos")) {
    return { id: "contenedor-productos", permitirCarrito: false };
  }
  return null;
}

function aplicarFiltrosCatalogo() {
  const info = obtenerContenedorCatalogoActual();
  if (!info) return;
  const contenedor = document.getElementById(info.id);
  if (!contenedor) return;

  const buscador = document.getElementById("buscador-catalogo");
  const termino = (buscador?.value || "").trim().toLowerCase();

  const filtrados = productosCache.filter((p) => {
    const coincideCategoria =
      categoriaActiva === "todos" ||
      String(p.id_categoria) === String(categoriaActiva) ||
      (p.categoria || "").trim().toLowerCase() === String(categoriaActiva).trim().toLowerCase();

    const coincideTexto =
      !termino ||
      (p.nombre || "").toLowerCase().includes(termino) ||
      (p.descripcion || "").toLowerCase().includes(termino) ||
      (p.ingredientes || "").toLowerCase().includes(termino) ||
      (p.categoria || "").toLowerCase().includes(termino);

    return coincideCategoria && coincideTexto;
  });

  renderizarCardsProductos(filtrados, contenedor, info.permitirCarrito);
}

function configurarBuscadorCatalogo() {
  const buscador = document.getElementById("buscador-catalogo");
  if (!buscador) return;

  buscador.addEventListener("input", () => {
    aplicarFiltrosCatalogo();
  });
}

async function cargarCategoriasFiltro() {
  const contenedor = document.getElementById("filtros-categorias");
  if (!contenedor) return;
  try {
    const res = await fetch(`${API_URL}/categorias`);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.categorias)) return;

    const vistas = new Set();
    categoriasCache = data.categorias.filter((c) => {
      const clave = (c.nombre || "").trim().toLowerCase();
      if (!clave || vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    });

    contenedor.innerHTML =
      `<button type="button" class="btn ${categoriaActiva === "todos" ? "btn-naranja active" : "btn-outline-cafe"} chip-categoria" data-cat="todos">Todos</button>` +
      categoriasCache
        .map((c) => {
          const activa = String(categoriaActiva) === String(c.id_categoria);
          return `<button type="button" class="btn ${activa ? "btn-naranja active" : "btn-outline-cafe"} chip-categoria" data-cat="${c.id_categoria}">${escapeHtml(c.nombre)}</button>`;
        })
        .join("");

    contenedor.querySelectorAll(".chip-categoria").forEach((btn) => {
      btn.addEventListener("click", () => {
        contenedor.querySelectorAll(".chip-categoria").forEach((b) => {
          b.classList.remove("btn-naranja", "active");
          b.classList.add("btn-outline-cafe");
        });
        btn.classList.remove("btn-outline-cafe");
        btn.classList.add("btn-naranja", "active");

        categoriaActiva = btn.getAttribute("data-cat") || "todos";
        aplicarFiltrosCatalogo();
      });
    });
  } catch (err) {
    console.warn("No se cargaron categorías:", err);
  }
}

async function cargarProductosTienda(contenedorId, permitirCarrito) {
  const contenedor = document.getElementById(contenedorId);
  if (!contenedor) return;
  try {
    const res = await fetch(`${API_URL}/productos`);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.productos) || data.productos.length === 0) {
      contenedor.innerHTML = `<div class="col-12 text-center text-muted py-4">Aún no hay productos disponibles en el catálogo.</div>`;
      return;
    }
    productosCache = data.productos;
    aplicarFiltrosCatalogo();
  } catch (err) {
    console.error("Error cargando productos:", err);
    contenedor.innerHTML = `<div class="col-12 text-center text-danger py-4">No se pudo cargar el menú en este momento.</div>`;
  }
}

function renderizarCardsProductos(productos, contenedor, permitirCarrito) {
  if (!contenedor) return;
  if (!productos || productos.length === 0) {
    contenedor.innerHTML = `<div class="col-12 text-center text-muted py-4">No hay productos que coincidan con este filtro.</div>`;
    return;
  }

  contenedor.innerHTML = productos
    .map((prod) => {
      const stock = Number(prod.stock || 0);
      const agotado = stock <= 0;
      const botonAccion = permitirCarrito
        ? `<button type="button" class="btn btn-naranja btn-sm rounded-pill px-3" ${agotado ? "disabled" : ""}
                   onclick="agregarAlCarrito(${prod.id_producto})">
             <i class="fa-solid fa-plus me-1"></i> ${agotado ? "Agotado" : "Agregar"}
           </button>`
        : `<a href="/login" class="btn btn-outline-cafe btn-sm rounded-pill px-3">Pedir</a>`;

      return `
        <div class="col-sm-6 col-md-4 col-lg-3">
          <div class="card producto-card h-100">
            <img src="${escapeHtml(rutaImagen(prod))}"
                 onerror="this.onerror=null;this.src='${IMG_POR_DEFECTO}'"
                 class="producto-img"
                 alt="${escapeHtml(prod.nombre)}" />
            <div class="card-body d-flex flex-column justify-content-between">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge bg-light text-dark border">${escapeHtml(prod.categoria || "Menú")}</span>
                  <small class="${agotado ? "text-danger fw-semibold" : "text-muted"}">
                    ${agotado ? "Sin stock" : `${stock} disp.`}
                  </small>
                </div>
                <h6 class="fw-bold text-cafe mb-1">${escapeHtml(prod.nombre)}</h6>
                <p class="small text-muted mb-2">${escapeHtml(prod.descripcion || "")}</p>
              </div>
              <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top">
                <span class="fw-bold fs-6 text-cafe">$${Number(prod.precio).toFixed(2)}</span>
                ${botonAccion}
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

function agregarAlCarrito(idProducto) {
  const prod = productosCache.find((p) => Number(p.id_producto) === Number(idProducto));
  if (!prod) return;
  const stockMax = Number(prod.stock || 0);
  const existente = carrito.find((i) => Number(i.id_producto) === Number(idProducto));
  const cantActual = existente ? existente.cantidad : 0;

  if (cantActual + 1 > stockMax) {
    mostrarAviso(`Solo quedan ${stockMax} unidades disponibles de ${prod.nombre}.`, "Stock limitado");
    return;
  }

  if (existente) {
    existente.cantidad += 1;
  } else {
    carrito.push({
      id_producto: prod.id_producto,
      nombre: prod.nombre,
      precio: Number(prod.precio),
      cantidad: 1,
    });
  }
  guardarCarrito();
}

function cambiarCantidadCarrito(idProducto, delta) {
  const idx = carrito.findIndex((i) => Number(i.id_producto) === Number(idProducto));
  if (idx === -1) return;
  const prod = productosCache.find((p) => Number(p.id_producto) === Number(idProducto));
  const stockMax = prod ? Number(prod.stock || 99) : 99;
  const nuevaCant = carrito[idx].cantidad + delta;

  if (nuevaCant <= 0) {
    carrito.splice(idx, 1);
  } else if (nuevaCant > stockMax) {
    mostrarAviso(`El stock máximo disponible para este producto es de ${stockMax} unidades.`, "Stock limitado");
    return;
  } else {
    carrito[idx].cantidad = nuevaCant;
  }
  guardarCarrito();
}

function renderizarCarrito() {
  const contador = document.getElementById("contador-carrito");
  const lista = document.getElementById("lista-carrito");
  const subEl = document.getElementById("carrito-subtotal");
  const totEl = document.getElementById("carrito-total");

  const totalItems = carrito.reduce((acc, item) => acc + item.cantidad, 0);
  if (contador) contador.textContent = String(totalItems);

  const subtotal = carrito.reduce((acc, item) => acc + item.precio * item.cantidad, 0);
  const total = carrito.length > 0 ? subtotal + ENVIO_FIJO : ENVIO_FIJO;

  if (subEl) subEl.textContent = `$${subtotal.toFixed(2)}`;
  if (totEl) totEl.textContent = `$${total.toFixed(2)}`;

  if (!lista) return;
  if (carrito.length === 0) {
    lista.innerHTML = `<p class="text-muted text-center py-4">Tu carrito está vacío.</p>`;
    return;
  }

  lista.innerHTML = carrito
    .map(
      (item) => `
      <div class="d-flex justify-content-between align-items-center border-bottom py-2">
        <div>
          <div class="fw-semibold small">${escapeHtml(item.nombre)}</div>
          <div class="text-muted small">$${item.precio.toFixed(2)} c/u</div>
        </div>
        <div class="d-flex align-items-center gap-1">
          <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2"
                  onclick="cambiarCantidadCarrito(${item.id_producto}, -1)">-</button>
          <span class="px-2 small fw-bold">${item.cantidad}</span>
          <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2"
                  onclick="cambiarCantidadCarrito(${item.id_producto}, 1)">+</button>
        </div>
      </div>
    `
    )
    .join("");
}

function configurarUbicacionCheckout() {
  const btn = document.getElementById("btn-usar-ubicacion");
  const inputMapa = document.getElementById("checkout-mapa");
  const inputLat = document.getElementById("checkout-lat");
  const inputLng = document.getElementById("checkout-lng");
  const estado = document.getElementById("estado-ubicacion");
  if (!btn) return;

  btn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      if (estado) estado.textContent = "Tu navegador no soporta geolocalización; puedes pegar el enlace.";
      return;
    }
    if (estado) {
      estado.className = "form-text text-muted";
      estado.textContent = "Obteniendo ubicación exacta...";
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(7);
        const lng = pos.coords.longitude.toFixed(7);
        if (inputLat) inputLat.value = lat;
        if (inputLng) inputLng.value = lng;
        if (inputMapa) inputMapa.value = `https://maps.google.com/?q=${lat},${lng}`;
        if (estado) {
          estado.className = "form-text text-success";
          estado.textContent = `Ubicación capturada (${lat}, ${lng})`;
        }
      },
      () => {
        if (estado) {
          estado.className = "form-text text-warning";
          estado.textContent = "No se obtuvo el GPS; puedes pegar tu enlace de Maps manualmente.";
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

function configurarMetodoPagoTransferencia() {
  const selectMetodo = document.getElementById("checkout-metodo");
  const boxTransferencia = document.getElementById("box-transferencia");
  const inputComprobante = document.getElementById("checkout-comprobante");
  const btnCopiar = document.getElementById("btn-copiar-cuenta");
  const cuentaTexto = document.getElementById("numero-cuenta-texto");

  if (!selectMetodo || !boxTransferencia) return;

  const actualizarVista = () => {
    const esTransferencia = selectMetodo.value === "Transferencia bancaria";
    boxTransferencia.classList.toggle("d-none", !esTransferencia);
    if (!esTransferencia && inputComprobante) {
      inputComprobante.value = "";
    }
  };

  selectMetodo.addEventListener("change", actualizarVista);
  actualizarVista();

  if (btnCopiar && cuentaTexto) {
    btnCopiar.addEventListener("click", async () => {
      const texto = cuentaTexto.textContent.trim();
      try {
        await navigator.clipboard.writeText(texto);
        mostrarAviso(`Número de cuenta copiado al portapapeles: ${texto}`, "Datos de transferencia");
      } catch (_) {
        mostrarAviso(`Número de cuenta: ${texto}`, "Datos de transferencia");
      }
    });
  }
}

function configurarCheckout() {
  const form = document.getElementById("form-checkout");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (carrito.length === 0) {
      mostrarAviso("Tu carrito está vacío. Agrega productos antes de confirmar tu pedido.", "Carrito vacío");
      return;
    }

    const direccion = document.getElementById("checkout-direccion")?.value.trim() || "";
    const ciudad = document.getElementById("checkout-ciudad")?.value.trim() || "";
    const telefono = document.getElementById("checkout-telefono")?.value.trim() || "";
    const metodo_pago = document.getElementById("checkout-metodo")?.value || "Contra entrega";
    const latitud = document.getElementById("checkout-lat")?.value || null;
    const longitud = document.getElementById("checkout-lng")?.value || null;
    const enlace_mapa = document.getElementById("checkout-mapa")?.value.trim() || "";
    const archivoComprobante = document.getElementById("checkout-comprobante")?.files?.[0] || null;

    if (!direccion || !ciudad) {
      mostrarAviso("Por favor completa la dirección y ciudad de entrega.", "Datos incompletos");
      return;
    }
    if (telefono && !/^[0-9+\-\s()]{7,20}$/.test(telefono)) {
      mostrarAviso("Ingresa un número de teléfono válido.", "Teléfono no válido");
      return;
    }
    if (metodo_pago === "Transferencia bancaria" && !archivoComprobante) {
      const confirmarSinEvidencia = await confirmarAccion(
        "Aún no has adjuntado la evidencia de tu transferencia bancaria. ¿Deseas registrar el pedido y enviarla después?",
        "Registrar pedido",
        "Transferencia sin evidencia"
      );
      if (!confirmarSinEvidencia) return;
    }

    try {
      let res;
      if (archivoComprobante) {
        const formData = new FormData();
        formData.append(
          "items",
          JSON.stringify(carrito.map((i) => ({ id_producto: i.id_producto, cantidad: i.cantidad })))
        );
        formData.append("direccion", direccion);
        formData.append("ciudad", ciudad);
        formData.append("telefono", telefono);
        formData.append("metodo_pago", metodo_pago);
        if (latitud) formData.append("latitud", latitud);
        if (longitud) formData.append("longitud", longitud);
        if (enlace_mapa) formData.append("enlace_mapa", enlace_mapa);
        formData.append("comprobante", archivoComprobante);

        res = await fetch(`${API_URL}/pedidos`, {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch(`${API_URL}/pedidos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: carrito.map((i) => ({ id_producto: i.id_producto, cantidad: i.cantidad })),
            direccion,
            ciudad,
            telefono,
            metodo_pago,
            latitud,
            longitud,
            enlace_mapa,
          }),
        });
      }

      const data = await res.json();
      if (data.ok) {
        mostrarAviso(
          `Tu pedido #${data.pedido.id_pedido} ha sido registrado correctamente. Total a pagar: $${Number(data.pedido.total).toFixed(2)}.`,
          "Pedido confirmado"
        );
        carrito = [];
        guardarCarrito();
        form.reset();
        const latEl = document.getElementById("checkout-lat");
        const lngEl = document.getElementById("checkout-lng");
        const estEl = document.getElementById("estado-ubicacion");
        const boxTrans = document.getElementById("box-transferencia");
        if (latEl) latEl.value = "";
        if (lngEl) lngEl.value = "";
        if (estEl) estEl.textContent = "";
        if (boxTrans) boxTrans.classList.add("d-none");

        const offcanvasEl = document.getElementById("offcanvasCarrito");
        if (offcanvasEl) bootstrap.Offcanvas.getInstance(offcanvasEl)?.hide();
        cargarProductosTienda("contenedor-productos-cliente", true);
        cargarMisPedidos();
      } else {
        mostrarAviso(data.mensaje || "No se pudo procesar el pedido.", "Error en el pedido");
      }
    } catch (err) {
      console.error(err);
      mostrarAviso("Error de conexión al enviar el pedido.", "Error de conexión");
    }
  });
}

async function cargarMisPedidos() {
  const tbody = document.getElementById("tabla-mis-pedidos");
  if (!tbody) return;
  try {
    const res = await fetch(`${API_URL}/mis_pedidos`);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.pedidos) || data.pedidos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">Aún no tienes pedidos registrados.</td></tr>`;
      return;
    }
    tbody.innerHTML = data.pedidos
      .map(
        (p) => `
        <tr>
          <td class="fw-bold">#${p.id_pedido}</td>
          <td>${escapeHtml(p.fecha_pedido)}</td>
          <td>${escapeHtml(p.productos || "")}</td>
          <td class="fw-semibold">$${Number(p.total).toFixed(2)}</td>
          <td><span class="badge bg-warning text-dark">${escapeHtml(p.estado)}</span></td>
        </tr>
      `
      )
      .join("");
  } catch (err) {
    console.error(err);
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-3">Error al cargar pedidos.</td></tr>`;
  }
}

/* ---------------- ABUELITA IA ---------------- */
function toggleChatWidget(forzarEstado) {
  const widget = document.getElementById("chat-widget");
  if (!widget) return;
  if (typeof forzarEstado === "boolean") {
    widget.classList.toggle("abierto", forzarEstado);
  } else {
    widget.classList.toggle("abierto");
  }
}

function agregarBurbujaChat(texto, esUsuario) {
  const cont = document.getElementById("chat-mensajes");
  if (!cont) return;
  const div = document.createElement("div");
  div.className = esUsuario ? "burbuja-usuario" : "burbuja-ia";
  div.textContent = texto;
  cont.appendChild(div);
  cont.scrollTop = cont.scrollHeight;
}

async function enviarMensajeIA(mensaje) {
  const limpio = (mensaje || "").trim();
  if (!limpio) return;
  agregarBurbujaChat(limpio, true);

  try {
    const res = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensaje: limpio }),
    });
    const data = await res.json();
    agregarBurbujaChat(data.respuesta || "No pude responder en este momento.", false);
  } catch (err) {
    console.error(err);
    agregarBurbujaChat("Ups, hubo un problema al conectar con Abuelita IA.", false);
  }
}

function enviarSugerenciaIA(texto) {
  toggleChatWidget(true);
  enviarMensajeIA(texto);
}

function configurarChatIA() {
  const form = document.getElementById("form-chat-ia");
  const input = document.getElementById("input-chat-ia");
  if (!form || !input) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const texto = input.value.trim();
    if (!texto) return;
    input.value = "";
    await enviarMensajeIA(texto);
  });
}

/* ---------------- ADMIN ---------------- */
function renderizarGraficoVentasSemana(semana) {
  const cont = document.getElementById("grafico-ventas-semana");
  const resumenEl = document.getElementById("resumen-grafico-semana");
  if (!cont) return;

  const rawLabels = Array.isArray(semana?.labels) ? semana.labels : [];
  const rawValores = Array.isArray(semana?.valores) ? semana.valores : [];

  const pares = rawLabels
    .map((label, idx) => ({
      label: String(label ?? ""),
      valor: Number(rawValores[idx] ?? 0) || 0,
    }))
    .filter((item) => /^(Lun|Mar|Mi[eé]|Jue|Vie)\b/i.test(item.label.trim()));

  const totalSemana = pares.reduce((acc, p) => acc + p.valor, 0);
  if (resumenEl) {
    resumenEl.textContent = `Acumulado reciente: $${totalSemana.toFixed(2)}`;
  }

  if (pares.length === 0) {
    cont.innerHTML = `<div class="text-center text-muted small py-4">Sin datos de ventas de lunes a viernes todavía.</div>`;
    return;
  }

  const maxValor = Math.max(...pares.map((p) => p.valor), 1);
  const ancho = 600;
  const alto = 155;
  const margenIzq = 16;
  const margenDer = 16;
  const altoAreaBarra = 92;
  const baseY = 118;
  const pasoX = (ancho - margenIzq - margenDer) / pares.length;
  const anchoBarra = Math.min(46, Math.max(24, pasoX * 0.45));

  const barrasSvg = pares
    .map((p, i) => {
      const centroX = margenIzq + pasoX * i + pasoX / 2;
      const x = centroX - anchoBarra / 2;
      const alturaBarra = p.valor > 0 ? Math.max(8, (p.valor / maxValor) * altoAreaBarra) : 3;
      const y = baseY - alturaBarra;
      const colorBarra = p.valor > 0 ? "#d96b27" : "#e5dfd7";

      return `
        <g>
          <text x="${centroX.toFixed(1)}" y="${(y - 6).toFixed(1)}"
                text-anchor="middle" font-size="11" font-weight="600" fill="#4a2c18">
            $${p.valor.toFixed(2)}
          </text>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${anchoBarra.toFixed(1)}"
                height="${alturaBarra.toFixed(1)}" rx="6" fill="${colorBarra}">
            <title>${escapeHtml(p.label)}: $${p.valor.toFixed(2)}</title>
          </rect>
          <text x="${centroX.toFixed(1)}" y="${(baseY + 18).toFixed(1)}"
                text-anchor="middle" font-size="11" fill="#6c757d">
            ${escapeHtml(p.label)}
          </text>
        </g>
      `;
    })
    .join("");

  cont.innerHTML = `
    <svg viewBox="0 0 ${ancho} ${alto}" class="w-100" style="max-height: 170px;" role="img"
         aria-label="Gráfico de ventas de lunes a viernes">
      <line x1="${margenIzq}" y1="${baseY}" x2="${ancho - margenDer}" y2="${baseY}"
            stroke="#e9ecef" stroke-width="1.5" />
      ${barrasSvg}
    </svg>
  `;
}

async function cargarEstadisticasAdmin() {
  try {
    const res = await fetch(`${API_URL}/admin/estadisticas`);
    const data = await res.json();
    if (!res.ok || !data.ok) return;

    const hoyEl = document.getElementById("stat-pedidos-hoy");
    const cliEl = document.getElementById("stat-clientes");
    const venEl = document.getElementById("stat-ventas");

    const pedidosHoy = Number(data.pedidos_hoy ?? 0);
    const clientes = Number(data.clientes ?? data.total_clientes ?? 0);
    const ventas = Number(data.ventas_total ?? data.ventas_acumuladas ?? 0);

    if (hoyEl) hoyEl.textContent = String(pedidosHoy);
    if (cliEl) cliEl.textContent = String(clientes);
    if (venEl) venEl.textContent = `$${ventas.toFixed(2)}`;

    renderizarGraficoVentasSemana(data.semana);
  } catch (err) {
    console.error("Error cargando estadísticas admin:", err);
  }
}

async function cargarCategoriasSelectAdmin() {
  const select = document.getElementById("prod-categoria");
  if (!select) return;
  try {
    const res = await fetch(`${API_URL}/categorias`);
    const data = await res.json();
    if (data.ok && Array.isArray(data.categorias) && data.categorias.length > 0) {
      categoriasCache = data.categorias;
      select.innerHTML = categoriasCache
        .map((c) => `<option value="${c.id_categoria}">${escapeHtml(c.nombre)}</option>`)
        .join("");
    }
  } catch (_) {}
}

async function cargarProductosAdmin() {
  const tbody = document.getElementById("tabla-productos-admin");
  if (!tbody) return;
  try {
    const res = await fetch(`${API_URL}/productos`);
    const data = await res.json();
    productosCache = data.productos || [];
    if (productosCache.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">Sin productos registrados.</td></tr>`;
      return;
    }
    tbody.innerHTML = productosCache
      .map(
        (p) => `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-2">
              <img src="${escapeHtml(rutaImagen(p))}" onerror="this.onerror=null;this.src='${IMG_POR_DEFECTO}'"
                   style="width:42px;height:42px;object-fit:cover;border-radius:8px;" alt="" />
              <div>
                <div class="fw-semibold">${escapeHtml(p.nombre)}</div>
                <small class="text-muted">${escapeHtml(p.descripcion || "")}</small>
              </div>
            </div>
          </td>
          <td>${escapeHtml(p.categoria || "")}</td>
          <td class="fw-semibold">$${Number(p.precio).toFixed(2)}</td>
          <td>${Number(p.stock)}</td>
          <td class="text-end">
            <button type="button" class="btn btn-sm btn-outline-primary me-1" onclick="editarProductoForm(${p.id_producto})">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="desactivarProductoAdmin(${p.id_producto})">
              <i class="fa-solid fa-trash"></i>
            </button>
          </td>
        </tr>
      `
      )
      .join("");
  } catch (err) {
    console.error(err);
  }
}

function editarProductoForm(idProducto) {
  const p = productosCache.find((item) => Number(item.id_producto) === Number(idProducto));
  if (!p) return;
  document.getElementById("prod-id").value = p.id_producto;
  document.getElementById("prod-nombre").value = p.nombre || "";
  document.getElementById("prod-precio").value = p.precio || "";
  document.getElementById("prod-stock").value = p.stock ?? 0;
  document.getElementById("prod-categoria").value = p.id_categoria || 1;
  document.getElementById("prod-descripcion").value = p.descripcion || "";
  document.getElementById("prod-ingredientes").value = p.ingredientes || "";
  document.getElementById("titulo-form-producto").textContent = `Editar producto #${p.id_producto}`;
  document.getElementById("btn-cancelar-edicion").classList.remove("d-none");
}

function resetFormProducto() {
  const form = document.getElementById("form-producto");
  if (form) form.reset();
  const idEl = document.getElementById("prod-id");
  const titEl = document.getElementById("titulo-form-producto");
  const btnCan = document.getElementById("btn-cancelar-edicion");
  if (idEl) idEl.value = "";
  if (titEl) titEl.textContent = "Nuevo producto";
  if (btnCan) btnCan.classList.add("d-none");
}

function configurarFormProductoAdmin() {
  const form = document.getElementById("form-producto");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const idProducto = document.getElementById("prod-id")?.value || "";
    const formData = new FormData(form);
    const url = idProducto ? `${API_URL}/productos/${idProducto}` : `${API_URL}/productos`;
    const method = idProducto ? "PUT" : "POST";

    try {
      const res = await fetch(url, { method, body: formData });
      const data = await res.json();
      if (data.ok) {
        mostrarAviso(data.mensaje || "Producto guardado correctamente.", "Catálogo actualizado");
        resetFormProducto();
        cargarProductosAdmin();
        cargarEstadisticasAdmin();
      } else {
        mostrarAviso(data.mensaje || "No se pudo guardar el producto.", "Error");
      }
    } catch (err) {
      console.error(err);
      mostrarAviso("Error de conexión al guardar el producto.", "Error de conexión");
    }
  });
}

async function desactivarProductoAdmin(idProducto) {
  const confirmado = await confirmarAccion(
    "¿Deseas quitar este producto del catálogo activo?",
    "Quitar producto",
    "Confirmar eliminación"
  );
  if (!confirmado) return;

  try {
    const res = await fetch(`${API_URL}/productos/${idProducto}`, { method: "DELETE" });
    const data = await res.json();
    if (data.ok) {
      mostrarAviso(data.mensaje || "Producto retirado del catálogo.", "Catálogo actualizado");
      cargarProductosAdmin();
    } else {
      mostrarAviso(data.mensaje || "No se pudo quitar el producto.", "Error");
    }
  } catch (err) {
    console.error(err);
    mostrarAviso("Error de conexión.", "Error de conexión");
  }
}

async function cargarPedidosAdmin() {
  const tbody = document.getElementById("tabla-pedidos-admin");
  if (!tbody) return;

  try {
    if (estadosPedidoCache.length === 0) {
      const resEst = await fetch(`${API_URL}/estados`);
      const dataEst = await resEst.json();
      if (dataEst.ok && Array.isArray(dataEst.estados)) {
        estadosPedidoCache = dataEst.estados;
      }
    }

    const res = await fetch(`${API_URL}/pedidos`);
    const data = await res.json();
    pedidosAdminCache = data.pedidos || [];

    if (pedidosAdminCache.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">No hay pedidos registrados.</td></tr>`;
      return;
    }

    tbody.innerHTML = pedidosAdminCache
      .map((p) => {
        const opcionesEstado = estadosPedidoCache
          .map(
            (st) =>
              `<option value="${st.id_estado}" ${Number(st.id_estado) === Number(p.id_estado) ? "selected" : ""}>${escapeHtml(st.nombre_estado)}</option>`
          )
          .join("");

        const mapaBtn = p.enlace_mapa
          ? `<a href="${escapeHtml(p.enlace_mapa)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-success me-1" title="Ver ubicación GPS"><i class="fa-solid fa-location-dot"></i></a>`
          : "";

        const compBtn = p.comprobante_url
          ? `<a href="/static/${escapeHtml(p.comprobante_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-info me-1" title="Ver comprobante"><i class="fa-solid fa-receipt"></i></a>`
          : "";

        return `
          <tr>
            <td class="fw-bold">#${p.id_pedido}</td>
            <td>
              <div class="fw-semibold">${escapeHtml(p.cliente || "Cliente")}</div>
              <small class="text-muted">${escapeHtml(p.direccion || "")}${p.ciudad ? ", " + escapeHtml(p.ciudad) : ""}</small>
            </td>
            <td><small>${escapeHtml(p.fecha_pedido || "")}</small></td>
            <td><small>${escapeHtml(p.productos || "")}</small></td>
            <td class="fw-semibold">$${Number(p.total || 0).toFixed(2)}</td>
            <td>
              <select class="form-select form-select-sm" style="min-width: 140px;"
                      onchange="cambiarEstadoPedidoAdmin(${p.id_pedido}, this.value)">
                ${opcionesEstado || `<option value="${p.id_estado}">${escapeHtml(p.estado || "")}</option>`}
              </select>
            </td>
            <td class="text-end">
              ${mapaBtn}
              ${compBtn}
              <button type="button" class="btn btn-sm btn-outline-danger" onclick="eliminarPedidoAdmin(${p.id_pedido})" title="Eliminar pedido">
                <i class="fa-solid fa-trash"></i>
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  } catch (err) {
    console.error("Error cargando pedidos admin:", err);
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-3">Error al cargar pedidos.</td></tr>`;
  }
}

async function cambiarEstadoPedidoAdmin(idPedido, nuevoEstado) {
  try {
    const res = await fetch(`${API_URL}/pedidos/${idPedido}/estado`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_estado: Number(nuevoEstado) }),
    });
    const data = await res.json();
    if (data.ok) {
      mostrarAviso(data.mensaje || "Estado actualizado.", "Pedido actualizado");
      cargarPedidosAdmin();
      cargarEstadisticasAdmin();
      cargarProductosAdmin();
    } else {
      mostrarAviso(data.mensaje || "No se pudo actualizar el estado.", "Aviso");
      cargarPedidosAdmin();
    }
  } catch (err) {
    console.error(err);
    mostrarAviso("Error de conexión al actualizar estado.", "Error de conexión");
  }
}

async function eliminarPedidoAdmin(idPedido) {
  const confirmado = await confirmarAccion(
    `¿Deseas eliminar el pedido #${idPedido}? Esta acción no se puede deshacer.`,
    "Eliminar pedido",
    "Confirmar eliminación"
  );
  if (!confirmado) return;

  try {
    const res = await fetch(`${API_URL}/pedidos/${idPedido}`, { method: "DELETE" });
    const data = await res.json();
    if (data.ok) {
      mostrarAviso(data.mensaje || "Pedido eliminado.", "Pedido eliminado");
      cargarPedidosAdmin();
      cargarEstadisticasAdmin();
      cargarProductosAdmin();
    } else {
      mostrarAviso(data.mensaje || "No se pudo eliminar el pedido.", "Error");
    }
  } catch (err) {
    console.error(err);
    mostrarAviso("Error de conexión.", "Error de conexión");
  }
}

async function cargarUsuariosAdmin() {
  const tbody = document.getElementById("tabla-usuarios-admin");
  if (!tbody) return;

  try {
    const res = await fetch(`${API_URL}/usuarios`);
    const data = await res.json();
    usuariosAdminCache = data.usuarios || [];

    if (usuariosAdminCache.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">No hay usuarios registrados.</td></tr>`;
      return;
    }

    tbody.innerHTML = usuariosAdminCache
      .map((u) => {
        const esAdmin = Number(u.id_rol) === 1;
        const activo = Number(u.estado) === 1;
        const nombreCompleto = `${u.nombre || ""} ${u.apellido || ""}`.trim() || "Usuario";

        return `
          <tr>
            <td class="fw-bold">#${u.id_usuario}</td>
            <td>${escapeHtml(nombreCompleto)}</td>
            <td>${escapeHtml(u.correo || "")}</td>
            <td>
              <span class="badge ${esAdmin ? "bg-dark" : "bg-light text-dark border"}">
                ${esAdmin ? "Administrador" : "Cliente"}
              </span>
            </td>
            <td>
              <span class="badge ${activo ? "bg-success" : "bg-secondary"}">
                ${activo ? "Activo" : "Inactivo"}
              </span>
            </td>
            <td class="text-end">
              <button type="button" class="btn btn-sm btn-outline-primary me-1"
                      onclick="cambiarRolUsuarioAdmin(${u.id_usuario}, ${esAdmin ? 2 : 1})">
                ${esAdmin ? "Hacer Cliente" : "Hacer Admin"}
              </button>
              <button type="button" class="btn btn-sm ${activo ? "btn-outline-warning" : "btn-outline-success"}"
                      onclick="cambiarEstadoUsuarioAdmin(${u.id_usuario}, ${activo ? 0 : 1})">
                ${activo ? "Desactivar" : "Activar"}
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  } catch (err) {
    console.error("Error cargando usuarios admin:", err);
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-3">Error al cargar usuarios.</td></tr>`;
  }
}

async function cambiarRolUsuarioAdmin(idUsuario, nuevoRol) {
  try {
    const res = await fetch(`${API_URL}/usuarios/cambiar_rol`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_usuario: idUsuario, nuevo_rol: nuevoRol }),
    });
    const data = await res.json();
    if (data.ok) {
      mostrarAviso(data.mensaje || "Rol actualizado.", "Usuario actualizado");
      cargarUsuariosAdmin();
      cargarEstadisticasAdmin();
    } else {
      mostrarAviso(data.mensaje || "No se pudo cambiar el rol.", "Aviso");
    }
  } catch (err) {
    console.error(err);
    mostrarAviso("Error de conexión.", "Error de conexión");
  }
}

async function cambiarEstadoUsuarioAdmin(idUsuario, nuevoEstado) {
  try {
    const res = await fetch(`${API_URL}/usuarios/cambiar_estado`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_usuario: idUsuario, estado: nuevoEstado }),
    });
    const data = await res.json();
    if (data.ok) {
      mostrarAviso(data.mensaje || "Estado del usuario actualizado.", "Usuario actualizado");
      cargarUsuariosAdmin();
      cargarEstadisticasAdmin();
    } else {
      mostrarAviso(data.mensaje || "No se pudo cambiar el estado.", "Aviso");
    }
  } catch (err) {
    console.error(err);
    mostrarAviso("Error de conexión.", "Error de conexión");
  }
}