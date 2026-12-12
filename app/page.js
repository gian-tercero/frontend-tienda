"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { apiRequest, imagenUrl } from "@/lib/api";

const CATEGORIAS = ["Todos", "Electrónica", "Ropa", "Accesorios", "Hogar", "Cuidado personal"];
const CART_KEY = "mitienda-carrito-id";

function dinero(valor) {
  return new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(Number(valor || 0));
}

export default function Home() {
  const [productos, setProductos] = useState([]);
  const [carrito, setCarrito] = useState([]);
  const [carritoId, setCarritoId] = useState("");
  const [categoria, setCategoria] = useState("Todos");
  const [busqueda, setBusqueda] = useState("");
  const [mostrarCarrito, setMostrarCarrito] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [modalCompra, setModalCompra] = useState(false);
  const [compra, setCompra] = useState(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [form, setForm] = useState({ nombre: "", precio: "", categoria_id: "1", imagen: null });

  const cargarCarrito = useCallback(async (id, catalogo) => {
    const datos = await apiRequest(`/api/carritos/${id}`);
    const lineas = datos.productos.map((linea) => {
      const producto = catalogo.find((p) => p.id === Number(linea.producto_id));
      return {
        ...producto,
        id: Number(linea.producto_id),
        detalleId: Number(linea.detalle_id),
        nombre: linea.nombre,
        imagen: linea.imagen,
        precio: Number(linea.precio_unitario),
        cantidad: Number(linea.cantidad),
      };
    });
    setCarrito(lineas);
  }, []);

  useEffect(() => {
    let activo = true;
    async function iniciar() {
      try {
        const lista = await apiRequest("/api/productos");
        if (!Array.isArray(lista)) throw new Error("La respuesta de productos no es válida.");
        const catalogo = lista.map((p) => ({ ...p, id: Number(p.id), precio: Number(p.precio) }));
        if (!activo) return;
        setProductos(catalogo);

        let id = localStorage.getItem(CART_KEY);
        if (!id || !/^\d+$/.test(id) || Number(id) <= 0) {
          const nuevo = await apiRequest("/api/carritos", { method: "POST" });
          id = String(nuevo.carrito_id);
          localStorage.setItem(CART_KEY, id);
        } else {
          try {
            await apiRequest(`/api/carritos/${id}`);
          } catch {
            const nuevo = await apiRequest("/api/carritos", { method: "POST" });
            id = String(nuevo.carrito_id);
            localStorage.setItem(CART_KEY, id);
          }
        }
        if (!activo) return;
        setCarritoId(id);
        await cargarCarrito(id, catalogo);
        setError("");
      } catch (e) {
        if (activo) setError(e.message || "No se pudo conectar con el servidor.");
      } finally {
        if (activo) setCargando(false);
      }
    }
    iniciar();
    return () => { activo = false; };
  }, [cargarCarrito]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 2800);
    return () => clearTimeout(t);
  }, [aviso]);

  const productosFiltrados = useMemo(() => productos.filter((p) => {
    const coincideTexto = p.nombre.toLowerCase().includes(busqueda.toLowerCase().trim());
    const coincideCategoria = categoria === "Todos" || p.categoria === categoria;
    return coincideTexto && coincideCategoria;
  }), [productos, busqueda, categoria]);

  const cantidadTotal = carrito.reduce((s, p) => s + p.cantidad, 0);
  const total = carrito.reduce((s, p) => s + p.precio * p.cantidad, 0);

  async function refrescarCarrito(mensaje) {
    await cargarCarrito(carritoId, productos);
    setAviso(mensaje);
  }

  async function agregar(producto) {
    if (ocupado || !carritoId) return;
    setOcupado(true);
    try {
      await apiRequest(`/api/carritos/${carritoId}/productos`, {
        method: "POST",
        body: JSON.stringify({ producto_id: producto.id, cantidad: 1 }),
      });
      await refrescarCarrito(`${producto.nombre} se agregó al carrito.`);
    } catch (e) { setAviso(e.message); }
    finally { setOcupado(false); }
  }

  async function cambiarCantidad(item, nuevaCantidad) {
    if (ocupado) return;
    setOcupado(true);
    try {
      const ruta = `/api/carritos/${carritoId}/productos/${item.detalleId}`;
      if (nuevaCantidad <= 0) {
        await apiRequest(ruta, { method: "DELETE" });
        await refrescarCarrito("Producto eliminado del carrito.");
      } else {
        await apiRequest(ruta, { method: "PUT", body: JSON.stringify({ cantidad: nuevaCantidad }) });
        await refrescarCarrito("Cantidad actualizada.");
      }
    } catch (e) { setAviso(e.message); }
    finally { setOcupado(false); }
  }

  async function vaciarCarrito() {
    if (ocupado || !carritoId) return;
    setOcupado(true);
    try {
      await apiRequest(`/api/carritos/${carritoId}`, { method: "DELETE" });
      await refrescarCarrito("El carrito está vacío.");
    } catch (e) { setAviso(e.message); }
    finally { setOcupado(false); }
  }

  async function confirmarCompra() {
    if (ocupado || carrito.length === 0) return;
    setOcupado(true);
    try {
      const resultado = await apiRequest(`/api/carritos/${carritoId}/compras`, { method: "POST" });
      setCompra({ id: resultado.compra_id, total: Number(resultado.total), cantidad: cantidadTotal });
      const nuevoId = String(resultado.carrito_id);
      setCarritoId(nuevoId);
      localStorage.setItem(CART_KEY, nuevoId);
      setCarrito([]);
      setAviso("¡Compra registrada correctamente!");
    } catch (e) { setAviso(e.message); }
    finally { setOcupado(false); }
  }

  async function registrarProducto(e) {
    e.preventDefault();
    if (!form.imagen) { setAviso("Selecciona una imagen para el producto."); return; }
    setOcupado(true);
    try {
      const datos = new FormData();
      datos.append("nombre", form.nombre);
      datos.append("precio", form.precio);
      datos.append("categoria_id", form.categoria_id);
      datos.append("imagen", form.imagen);
      await apiRequest("/api/productos", { method: "POST", body: datos });
      const lista = await apiRequest("/api/productos");
      setProductos(lista.map((p) => ({ ...p, id: Number(p.id), precio: Number(p.precio) })));
      setForm({ nombre: "", precio: "", categoria_id: "1", imagen: null });
      e.target.reset();
      setMostrarFormulario(false);
      setAviso("Producto registrado correctamente.");
    } catch (e2) { setAviso(e2.message); }
    finally { setOcupado(false); }
  }

  return (
    <main className="min-h-screen">
      {aviso && <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-xl">{aviso}</div>}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <a href="#" className="text-2xl font-black tracking-tight text-indigo-700">MiTienda<span className="text-slate-900">.</span></a>
          <div className="min-w-52 flex-1 md:max-w-xl">
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar productos..." aria-label="Buscar productos" className="w-full rounded-full border border-slate-200 bg-slate-50 px-5 py-3 text-sm outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100" />
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setMostrarFormulario(!mostrarFormulario)} className="rounded-full border border-indigo-200 px-4 py-3 text-sm font-bold text-indigo-700 hover:bg-indigo-50">＋ Producto</button>
            <button onClick={() => setMostrarCarrito(!mostrarCarrito)} className="rounded-full bg-indigo-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-800">🛒 Carrito ({cantidadTotal})</button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 pt-8">
        <div className="overflow-hidden rounded-[2rem] bg-gradient-to-r from-slate-950 via-indigo-950 to-indigo-700 px-7 py-12 text-white shadow-xl md:px-14 md:py-16">
          <p className="mb-4 text-xs font-bold uppercase tracking-[.28em] text-indigo-200">Tu tienda online</p>
          <h1 className="max-w-2xl text-3xl font-black leading-tight md:text-5xl">Todo lo que buscas, en un solo lugar.</h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-indigo-100 md:text-base">Explora nuestro catálogo, encuentra tus productos favoritos y realiza tu compra de manera rápida y sencilla.</p>
          <a href="#catalogo" className="mt-7 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-800 hover:bg-indigo-50">Explorar catálogo <span className="ml-2">→</span></a>
        </div>
      </section>

      {mostrarFormulario && (
        <section className="mx-auto mt-8 max-w-7xl px-5">
          <form onSubmit={registrarProducto} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div><p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Administración</p><h2 className="text-xl font-black">Registrar producto</h2></div>
              <button type="button" onClick={() => setMostrarFormulario(false)} className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100">✕</button>
            </div>
            <div className="grid gap-4 md:grid-cols-4">
              <input required maxLength={150} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre del producto" className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500" />
              <input required min="0" step="0.01" type="number" value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} placeholder="Precio (S/)" className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500" />
              <select value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })} className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500">
                <option value="1">Electrónica</option><option value="2">Ropa</option><option value="3">Accesorios</option><option value="4">Hogar</option><option value="5">Cuidado personal</option>
              </select>
              <input required type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(e) => setForm({ ...form, imagen: e.target.files?.[0] || null })} className="min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <p className="mt-2 text-xs text-slate-500">Formatos permitidos: JPG, PNG o WEBP. Tamaño máximo: 5 MB.</p>
            <button disabled={ocupado} className="mt-5 rounded-xl bg-indigo-700 px-6 py-3 text-sm font-bold text-white hover:bg-indigo-800">{ocupado ? "Guardando..." : "Guardar producto"}</button>
          </form>
        </section>
      )}

      <div id="catalogo" className={`mx-auto grid max-w-7xl gap-8 px-5 py-10 ${mostrarCarrito ? "lg:grid-cols-[1fr_360px]" : "grid-cols-1"}`}>
        <section>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Catálogo</p><h2 className="mt-1 text-2xl font-black text-slate-900">Nuestros productos</h2><p className="mt-1 text-sm text-slate-500">{cargando ? "Cargando productos..." : `${productosFiltrados.length} productos encontrados`}</p></div>
            <button onClick={() => { setCategoria("Todos"); setBusqueda(""); }} className="text-sm font-semibold text-indigo-700 hover:underline">Limpiar filtros</button>
          </div>

          {error && <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><strong>Error de conexión:</strong> {error}<p className="mt-1">Verifica que MySQL y el backend estén encendidos.</p></div>}

          <div className="mb-7 flex flex-wrap gap-2">
            {CATEGORIAS.map((item) => <button key={item} onClick={() => setCategoria(item)} className={`rounded-full px-4 py-2.5 text-xs font-bold transition ${categoria === item ? "bg-indigo-700 text-white shadow-md shadow-indigo-200" : "border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700"}`}>{item}</button>)}
          </div>

          {cargando ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1,2,3].map((x) => <div key={x} className="h-80 animate-pulse rounded-2xl bg-slate-200" />)}</div> :
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {productosFiltrados.map((producto) => (
                <article key={producto.id} className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
                  <div className="relative flex h-52 items-center justify-center overflow-hidden bg-slate-100">
                    {producto.imagen ? <Image src={imagenUrl(producto.imagen)} alt={producto.nombre} width={640} height={440} unoptimized className="h-full w-full object-contain p-5 transition duration-300 group-hover:scale-105" /> : <span className="text-sm text-slate-400">Imagen no disponible</span>}
                    <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700 shadow-sm">{producto.categoria}</span>
                  </div>
                  <div className="p-5">
                    <h3 className="min-h-12 text-base font-bold text-slate-800">{producto.nombre}</h3>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-xl font-black text-slate-950">{dinero(producto.precio)}</span>
                      <button disabled={ocupado || !carritoId} onClick={() => agregar(producto)} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-800">Agregar +</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          }
          {!cargando && productosFiltrados.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">No encontramos productos con esos filtros.</div>}
        </section>

        {mostrarCarrito && <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24">
          <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">Tu pedido</p><h2 className="text-xl font-black">Carrito de compra</h2></div><button onClick={() => setMostrarCarrito(false)} aria-label="Cerrar carrito" className="rounded-lg px-3 py-2 text-slate-400 hover:bg-slate-100">✕</button></div>
          {carrito.length === 0 ? <p className="py-10 text-center text-sm text-slate-400">Aún no has agregado productos.</p> : <>
            <div className="max-h-[460px] space-y-4 overflow-y-auto pr-1">
              {carrito.map((item) => <div key={item.detalleId} className="border-b border-slate-100 pb-4">
                <div className="flex gap-3">
                  {item.imagen && <Image src={imagenUrl(item.imagen)} alt="" width={64} height={64} unoptimized className="h-16 w-16 rounded-xl bg-slate-100 object-contain p-1" />}
                  <div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-800">{item.nombre}</p><p className="mt-1 text-xs text-slate-500">{dinero(item.precio)} por unidad</p><p className="mt-1 text-sm font-black text-indigo-700">{dinero(item.precio * item.cantidad)}</p></div>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <button disabled={ocupado} onClick={() => cambiarCantidad(item, item.cantidad - 1)} className="h-8 w-8 rounded-lg border border-slate-200 font-bold hover:bg-slate-50">−</button>
                  <span className="min-w-5 text-center text-sm font-bold">{item.cantidad}</span>
                  <button disabled={ocupado} onClick={() => cambiarCantidad(item, item.cantidad + 1)} className="h-8 w-8 rounded-lg border border-slate-200 font-bold hover:bg-slate-50">+</button>
                  <button disabled={ocupado} onClick={() => cambiarCantidad(item, 0)} className="ml-auto text-xs font-semibold text-red-500 hover:underline">Eliminar</button>
                </div>
              </div>)}
            </div>
            <div className="mt-5 space-y-2 border-t border-slate-100 pt-5"><div className="flex justify-between text-sm text-slate-500"><span>Unidades</span><span>{cantidadTotal}</span></div><div className="flex justify-between text-lg font-black"><span>Total</span><span className="text-indigo-700">{dinero(total)}</span></div></div>
            <button disabled={ocupado} onClick={() => { setCompra(null); setModalCompra(true); }} className="mt-5 w-full rounded-xl bg-indigo-700 py-3.5 text-sm font-bold text-white hover:bg-indigo-800">Finalizar compra</button>
            <button disabled={ocupado} onClick={vaciarCarrito} className="mt-3 w-full py-2 text-xs font-semibold text-red-500 hover:underline">Vaciar carrito</button>
          </>}
        </aside>}
      </div>

      <footer className="mt-10 border-t border-slate-200 bg-white px-5 py-8 text-center text-xs text-slate-500">© 2026 MiTienda. Laboratorio 14 – Carrito de compra.</footer>

      {modalCompra && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="titulo-compra" className="w-full max-w-lg rounded-3xl bg-white p-7 shadow-2xl">
          <div className="mb-6 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-indigo-600">MiTienda</p><h2 id="titulo-compra" className="mt-1 text-2xl font-black">Resumen de compra</h2></div><button onClick={() => setModalCompra(false)} className="rounded-lg px-3 py-2 text-slate-400 hover:bg-slate-100">✕</button></div>
          {compra ? <div className="rounded-2xl bg-emerald-50 p-5 text-emerald-800"><p className="text-lg font-black">¡Compra registrada!</p><p className="mt-2 text-sm">Número de compra: <strong>#{compra.id}</strong></p><p className="mt-1 text-sm">{compra.cantidad} unidades · <strong>{dinero(compra.total)}</strong></p></div> : <>
            <div className="max-h-64 space-y-3 overflow-y-auto">{carrito.map((item) => <div key={item.detalleId} className="flex justify-between gap-4 border-b border-slate-100 pb-3 text-sm"><div><p className="font-bold">{item.nombre}</p><p className="mt-1 text-xs text-slate-500">{item.cantidad} × {dinero(item.precio)}</p></div><p className="font-bold">{dinero(item.cantidad * item.precio)}</p></div>)}</div>
            <div className="mt-5 flex justify-between text-lg font-black"><span>Total a pagar</span><span className="text-indigo-700">{dinero(total)}</span></div>
          </>}
          <button onClick={() => setModalCompra(false)} className="mt-6 w-full rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">{compra ? "Cerrar" : "Seguir comprando"}</button>
          {!compra && <button disabled={ocupado} onClick={confirmarCompra} className="mt-3 w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700">{ocupado ? "Registrando compra..." : "Confirmar compra"}</button>}
        </div>
      </div>}
    </main>
  );
}
