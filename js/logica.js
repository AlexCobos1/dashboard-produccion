/* ==================================================================
   logica.js — Estado, almacenamiento y reglas de negocio
   ================================================================== */

/* ---------------- 1. ESTADO EN MEMORIA Y LLAVES DE GUARDADO ----------------
   Aquí definimos las variables globales de la aplicación y los nombres
   con los que se guardarán en la base de datos (Firebase).
   Si cambias las llaves (STORAGE_KEY), empezarás con una base de datos en blanco.
------------------------------------------------------------------------- */
const state = {
  programacion: [],
  historico: [],
  historialOps: [],
  cortesTurno: [],
  horariosAlim: {}, 
  usuario: '',
  totalUnidadesTeoricas: 0
};
// ====== Llaves para guardar en Firebase y respaldo local ======
const STORAGE_KEY_PROG = 'sp_programacion_v1';
const STORAGE_KEY_HIST = 'sp_historico_v1';
const STORAGE_KEY_USER = 'sp_usuario_v1';
const STORAGE_KEY_TOTAL_TEORICO = 'sp_total_teorico_v1';
const STORAGE_KEY_CORTES = 'sp_cortes_turno_v1';
const STORAGE_KEY_HISTORIAL_OPS = 'sp_historial_ops_v1';
const STORAGE_KEY_ALIMENTACION = 'sp_alimentacion_v1'; 

/* ---------------- 2. CONEXIÓN A FIREBASE ----------------
   Estas son credenciales de servidor en la nube.
   Si algún día se cambia de cuenta de Google/Firebase, hay reemplazar esto.
------------------------------------------------------- */
const firebaseConfig = {
  apiKey: "AIzaSyABgoxELml0chya1waw0mFEeLX5oysfa2c",
  authDomain: "mes-produccion-tocancipa.firebaseapp.com",
  databaseURL: "https://mes-produccion-tocancipa-default-rtdb.firebaseio.com",
  projectId: "mes-produccion-tocancipa",
  storageBucket: "mes-produccion-tocancipa.firebasestorage.app",
  messagingSenderId: "748547004390",
  appId: "1:748547004390:web:4c4a27eeba8d0795592827",
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();

/* ---------------- 3. FUNCIONES DE LECTURA Y ESCRITURA EN NUBE ---------------- */
async function storageGet(key){
  try {
    const snapshot = await db.ref(key).once('value');
    if (snapshot.exists() && snapshot.val() !== null) {
      window.localStorage.setItem(key, snapshot.val());
      return snapshot.val();
    }
    return window.localStorage.getItem(key);
  } catch (error) {
    console.error(`Error leyendo ${key} de Firebase (usando respaldo local):`, error);
    return window.localStorage.getItem(key);
  }
}

async function storageSet(key, value){
  try {
    window.localStorage.setItem(key, value);
    await db.ref(key).set(value);
    return true;
  } catch (error) {
    console.error(`Error guardando ${key} en Firebase (guardado solo local):`, error);
    return false;
  }
}

/* Funciones rápidas para guardar cada módulo por separado */
function guardarProgramacion(){ return storageSet(STORAGE_KEY_PROG, JSON.stringify(state.programacion)); }
function guardarHistorico(){ return storageSet(STORAGE_KEY_HIST, JSON.stringify(state.historico)); }
function guardarUsuario(){ return storageSet(STORAGE_KEY_USER, state.usuario || ''); }
function guardarTotalTeorico(){ return storageSet(STORAGE_KEY_TOTAL_TEORICO, String(state.totalUnidadesTeoricas || 0)); }
function guardarCortesTurno(){ return storageSet(STORAGE_KEY_CORTES, JSON.stringify(state.cortesTurno)); }
function guardarHistorialOps(){ return storageSet(STORAGE_KEY_HISTORIAL_OPS, JSON.stringify(state.historialOps)); }
function guardarHorariosAlim(){ return storageSet(STORAGE_KEY_ALIMENTACION, JSON.stringify(state.horariosAlim)); } // NUEVO

function seedProgramacionSiVacio(){
  state.programacion = SEED_PROGRAMACION.map(p => ({...p}));
}

/* ---------------- 4. INICIALIZACIÓN DEL SISTEMA ----------------
   Esta función arranca cuando la página carga. Descarga todos los datos
   de Firebase y los mete en la variable "state" para que la app sea rápida.
----------------------------------------------------------------- */
async function inicializarEstado(){
  const [
    progRaw, histRaw, userRaw, totalTeoricoRaw, cortesRaw, historialOpsRaw, alimentacionRaw
  ] = await Promise.all([
    storageGet(STORAGE_KEY_PROG),
    storageGet(STORAGE_KEY_HIST),
    storageGet(STORAGE_KEY_USER),
    storageGet(STORAGE_KEY_TOTAL_TEORICO),
    storageGet(STORAGE_KEY_CORTES),
    storageGet(STORAGE_KEY_HISTORIAL_OPS),
    storageGet(STORAGE_KEY_ALIMENTACION) // NUEVO
  ]);

  // Carga de Programación
  try { state.programacion = progRaw ? JSON.parse(progRaw) : []; } 
  catch (error) { state.programacion = []; }

  // Carga de Histórico
  try { state.historico = histRaw ? JSON.parse(histRaw) : []; } 
  catch (error) { state.historico = []; }

  // Validaciones de seguridad para evitar errores si la base de datos está vacía
  if (!Array.isArray(state.programacion)){
    state.programacion = [];
    await guardarProgramacion();
  }
  state.programacion.forEach(function(op){
    if (typeof op.cerrada === 'undefined') op.cerrada = false;
    if (typeof op.iniciada === 'undefined') op.iniciada = false;
    if (typeof op.fechaCierre === 'undefined') op.fechaCierre = null;
    if (typeof op.cerradaPor === 'undefined') op.cerradaPor = null;
  });

  if (!Array.isArray(state.historico)){
    state.historico = [];
    await guardarHistorico();
  }

  state.usuario = userRaw || '';
  state.totalUnidadesTeoricas = Number(totalTeoricoRaw || 0);

  // Carga de Cortes de Turno y Tiempos Físicos
  try{ state.cortesTurno = cortesRaw ? JSON.parse(cortesRaw) : []; }
  catch{ state.cortesTurno = []; }

  try{ state.historialOps = historialOpsRaw ? JSON.parse(historialOpsRaw) : []; }
  catch{ state.historialOps = []; }

// NUEVO: CARGAR HORARIOS DE ALIMENTACIÓN (GRUPO 1 Y 2) + PAUSAS ACTIVAS
  const defaultHorarios = {
    lv_t1_g1: '11:10', lv_t1_g2: '11:20', lv_t1_pausa: '',
    lv_t2_g1: '',      lv_t2_g2: '',      lv_t2_pausa: '',
    lv_t3_g1: '',      lv_t3_g2: '',      lv_t3_pausa: '',
    s_t1_g1: '',       s_t1_g2: '',       s_t1_pausa: '',
    s_t2_g1: '',       s_t2_g2: '',       s_t2_pausa: '',
    s_t3_g1: '',       s_t3_g2: '',       s_t3_pausa: '',
    d_t1_g1: '',       d_t1_g2: '',       d_t1_pausa: '',
    d_t2_g1: '',       d_t2_g2: '',       d_t2_pausa: ''
  };
  try {
    const parsed = alimentacionRaw ? JSON.parse(alimentacionRaw) : {};
    state.horariosAlim = { ...defaultHorarios };
    ['lv_t1', 'lv_t2', 'lv_t3', 's_t1', 's_t2', 's_t3', 'd_t1', 'd_t2'].forEach(pref => {
      state.horariosAlim[`${pref}_g1`] = typeof parsed[`${pref}_g1`] === 'string' ? parsed[`${pref}_g1`] : defaultHorarios[`${pref}_g1`];
      state.horariosAlim[`${pref}_g2`] = typeof parsed[`${pref}_g2`] === 'string' ? parsed[`${pref}_g2`] : defaultHorarios[`${pref}_g2`];
      state.horariosAlim[`${pref}_pausa`] = typeof parsed[`${pref}_pausa`] === 'string' ? parsed[`${pref}_pausa`] : '';
    });
  } catch {
    state.horariosAlim = { ...defaultHorarios };
  }
}
/* ---------------- 5. UTILIDADES Y FORMATOS DE TEXTO ---------------- */
const fmtInt   = n => Math.round(n||0).toLocaleString('es-CO');
const fmtDec   = (n,d=1) => (n||0).toLocaleString('es-CO', {minimumFractionDigits:d, maximumFractionDigits:d});
const fmtPct0  = n => Math.round((n||0)*100) + '%';
const fmtPct1  = n => ((n||0)*100).toLocaleString('es-CO', {minimumFractionDigits:1, maximumFractionDigits:1}) + '%';

function horaDecimalATexto(h){
  h = ((h % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const hh2 = mm === 60 ? hh+1 : hh;
  const mm2 = mm === 60 ? 0 : mm;
  return String(hh2 % 24).padStart(2,'0') + ':' + String(mm2).padStart(2,'0');
}
function toDecimalHour(date){ return date.getHours() + date.getMinutes()/60 + date.getSeconds()/3600; }
function fechaISO(date){
  const y=date.getFullYear(), m=String(date.getMonth()+1).padStart(2,'0'), d=String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
function obtenerFechaOperativa(fechaHora){
  const fecha = new Date(fechaHora);
  // Las horas de 00:00 a 13:59 pertenecen operativamente al día anterior.
  // ajustar el "14" si el cambio de día operativo cambia de horario.
  if (fecha.getHours() < 14){
    fecha.setDate(fecha.getDate() - 1);
  }
  return fechaISO(fecha);
}
function fechaTexto(iso){
  const [y,m,d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function horaTexto(date){
  return String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0')+':'+String(date.getSeconds()).padStart(2,'0');
}
function horaDeRegistro(hStr){ return parseInt(hStr.split(':')[0],10); }
function uid(){ return 'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

function buscarProgramacion(linea, op){
  const l = (linea||'').trim().toUpperCase();
  const o = (op==null? '': String(op)).trim();
  return state.programacion.find(p => p.linea.trim().toUpperCase()===l && String(p.op).trim()===o) || null;
}

function registrarInicioTramoOP(prog, fechaInicio){
  const existe = state.historialOps.find(function(item){
    return (item.linea === prog.linea && item.op === prog.op && item.finReal === null);
  });
  if (existe) return;

  state.historialOps.push({
    linea: prog.linea,
    op: prog.op,
    uph: prog.uph,
    inicioReal: fechaInicio,
    finReal: null
  });
  guardarHistorialOps();
}


function calcularDescuentoAlimentacion(linea, fechaInicio, fechaFin) {
  if (!state.horariosAlim) return 0;
  
  const g1 = ['VERSAFILL', 'MANUAL 1', 'PKB 6', 'MANUAL 2', 'MANUAL 3', 'MRM', 'ESMALTES'];
  const g2 = ['PKB 1', 'PKB 2', 'PKB 3', 'PKB 4', 'PKB 5', 'OMAS', 'PROBADORES'];
  
  const lin = (linea || '').trim().toUpperCase();
  let grupo = g1.includes(lin) ? 1 : (g2.includes(lin) ? 2 : (lin === 'GENERAL' ? 1 : 0));
  
  let descuentoHoras = 0;
  const pausasAplicadas = new Set();
  
  const getDiaOperativo = (fecha) => {
     const d = new Date(fecha);
     if (d.getHours() < 6) d.setDate(d.getDate() - 1);
     d.setHours(0,0,0,0);
     return d;
  };

  const diaOpInicio = getDiaOperativo(fechaInicio);
  const diaOpFin = getDiaOperativo(fechaFin);
  
  const diasOperativos = [];
  let currentOp = new Date(diaOpInicio);
  while(currentOp <= diaOpFin) {
     diasOperativos.push(new Date(currentOp));
     currentOp.setDate(currentOp.getDate() + 1);
  }
  
  diasOperativos.forEach(diaOp => {
     const dayOfWeek = diaOp.getDay(); 
     let pfx = 'lv'; 
     if (dayOfWeek === 6) pfx = 's'; 
     else if (dayOfWeek === 0) pfx = 'd';
     
     ['t1', 't2', 't3'].forEach(t => {
        // 1. Descuento de Alimentación (50 min) según Grupo 1 o Grupo 2
        if (grupo > 0) {
           const horaAlim = state.horariosAlim[`${pfx}_${t}_g${grupo}`];
           if (horaAlim) {
              const [h, m] = horaAlim.split(':').map(Number);
              if (!Number.isNaN(h) && !Number.isNaN(m)) {
                 const inicioPausa = new Date(diaOp);
                 if (t === 't3' && h < 14) inicioPausa.setDate(inicioPausa.getDate() + 1);
                 inicioPausa.setHours(h, m, 0, 0);
                 const pausaId = `ALIM_${inicioPausa.getTime()}`;
                 
                 if (!pausasAplicadas.has(pausaId)) {
                    const pausaFin = new Date(inicioPausa.getTime() + (50 * 60000));
                    const maxInicio = new Date(Math.max(fechaInicio, inicioPausa));
                    const minFin = new Date(Math.min(fechaFin, pausaFin));
                    if (maxInicio < minFin) {
                       descuentoHoras += (minFin - maxInicio) / 3600000; 
                       pausasAplicadas.add(pausaId);
                    }
                 }
              }
           }
        }

        // 2. Descuento de Pausa Activa (10 min - única por turno para todas las líneas)
        const horaPausa = state.horariosAlim[`${pfx}_${t}_pausa`];
        if (horaPausa) {
           const [hp, mp] = horaPausa.split(':').map(Number);
           if (!Number.isNaN(hp) && !Number.isNaN(mp)) {
              const inicioPausaActiva = new Date(diaOp);
              if (t === 't3' && hp < 14) inicioPausaActiva.setDate(inicioPausaActiva.getDate() + 1);
              inicioPausaActiva.setHours(hp, mp, 0, 0);
              const pausaActivaId = `PAUSA_${inicioPausaActiva.getTime()}`;
              
              if (!pausasAplicadas.has(pausaActivaId)) {
                 const pausaActivaFin = new Date(inicioPausaActiva.getTime() + (10 * 60000));
                 const maxInicioP = new Date(Math.max(fechaInicio, inicioPausaActiva));
                 const minFinP = new Date(Math.min(fechaFin, pausaActivaFin));
                 if (maxInicioP < minFinP) {
                    descuentoHoras += (minFinP - maxInicioP) / 3600000; 
                    pausasAplicadas.add(pausaActivaId);
                 }
              }
           }
        }
     });
  });
  
  return Math.min(descuentoHoras, 3.0); 
}
/* ---------------- 7. REGISTRO DE PRODUCCIÓN HORA A HORA (CORE) ----------------
   Esta es la función más importante. Recibe las unidades, calcula los acumulados,
   determina el cumplimiento y le descuenta los tiempos de alimentación.
--------------------------------------------------------------------------------- */
function registrarProduccion(opts){
  const { linea: lineaIn, op: opIn, acumuladoStr, usuario, observacion,
          timestamp, forzarSobreproduccion, guardar = true,
          cajaAnterior = null, cajaActual = null, cajaSaldo = 0 } = opts;

  const linea = (lineaIn || '').trim();
  if (!linea) return { ok:false, icon:'warning', title:'Dato obligatorio', message:'Seleccione una línea.' };
  
  const op = (opIn == null ? '' : String(opIn)).trim();
  if (!op) return { ok:false, icon:'warning', title:'Dato obligatorio', message:'Seleccione o escriba una OP.' };
  
  const cantidadHora = Number(acumuladoStr);

  if (acumuladoStr === '' || acumuladoStr == null || Number.isNaN(cantidadHora)){
    return { ok:false, icon:'warning', title:'Dato incorrecto', message:'Digite las unidades producidas en la hora.' };
  }
  
  if (cantidadHora < 0){
    return { ok:false, icon:'warning', title:'Dato incorrecto', message:'Las unidades producidas en la hora no pueden ser negativas.' };
  }
  
  const ahora = timestamp || new Date();
  const prog = buscarProgramacion(linea, op);

  if (!prog) {
    return { ok:false, icon:'error', title:'OP no válida', message:`La OP ${op} no pertenece a la línea ${linea} o no está disponible.` };
  }
  if (prog.cerrada === true) {
    return { ok:false, icon:'warning', title:'OP cerrada', message:`La OP ${op} fue cerrada y ya no admite registros.` };
  }
  if (prog.iniciada !== true) {
    return { ok:false, icon:'warning', title:'OP no iniciada', message:`La OP ${op} aún no se ha iniciado. Presione "INICIAR OP".` };
  }

  registrarInicioTramoOP(prog, ahora.toISOString());

  // Cálculos de acumulado anterior sumando la hora actual
  const previos = state.historico
    .filter(r => r.linea.toUpperCase() === linea.toUpperCase() && String(r.op).trim() === op)
    .sort((a,b) => a.ts.localeCompare(b.ts));

  const acumuladoAnterior = previos.length ? previos[previos.length - 1].acumulado : 0;
  const acumuladoNum = acumuladoAnterior + cantidadHora;

  // Alerta de sobreproducción
  if (prog.cantidad > 0 && acumuladoNum > prog.cantidad && !forzarSobreproduccion){
    return {
      ok:'confirm', icon:'warning', title:'Confirmar sobreproducción',
      message:`El acumulado supera la cantidad programada de ${fmtInt(prog.cantidad)} unidades.\n¿Desea guardar el registro?`,
      pending:{ linea, op, acumuladoStr, usuario, observacion, timestamp, guardar }
    };
  }

  const nowDec = toDecimalHour(ahora);
  let planAcumulado = 0;

  // CÁLCULO MATEMÁTICO DEL PLAN ESPERADO (Descuenta el almuerzo automáticamente)
  // Se inicializa el escudo de almuerzo
  if (prog.uph > 0) {
    let horasTranscurridas = 0;
    let descuentoAlimentacion = 0; 
    
    // 1. Buscamos TODOS los tiempos reales del cronómetro de esta OP
    const tramosOp = state.historialOps.filter(
      item => item.linea === linea && String(item.op) === op
    );

    if (tramosOp.length > 0) {
      tramosOp.forEach(tramo => {
        if (tramo.inicioReal) {
          const inicio = new Date(tramo.inicioReal);
          const fin = tramo.finReal ? new Date(tramo.finReal) : ahora;
          
          horasTranscurridas += (fin - inicio) / 3600000;
          // Si la máquina estuvo encendida durante la hora de almuerzo, calculamos cuántos minutos se le descuentan
          descuentoAlimentacion += calcularDescuentoAlimentacion(linea, inicio, fin);
        }
      });
    } else {
      // Respaldo por si hay una OP antigua y no usaron el botón de INICIAR OP
      horasTranscurridas = nowDec - prog.horaInicio;
      if (String(prog.turno || '').toUpperCase() === 'T3' && horasTranscurridas < 0) {
        horasTranscurridas += 24;
      }
    }

    // APLICAR ESCUDO DE ALIMENTACIÓN AL RELOJ FISICO
    horasTranscurridas -= descuentoAlimentacion;
    if (horasTranscurridas < 0) horasTranscurridas = 0;

    // No exigir más horas de las que dura la OP en su totalidad
    if (Number.isFinite(Number(prog.duracion)) && Number(prog.duracion) > 0) {
      horasTranscurridas = Math.min(horasTranscurridas, Number(prog.duracion));
    }

    // Cálculo final: Tiempo físico trabajado * UPH esperado
    planAcumulado = horasTranscurridas * Number(prog.uph);
    
    if (Number(prog.cantidad) > 0 && planAcumulado > Number(prog.cantidad)){
      planAcumulado = Number(prog.cantidad); // Nunca pedir más del total programado
    }
  }

  const diferencia = acumuladoNum - planAcumulado;
  const uphObjetivo = Number(prog.uph || 0);
  const cumplimiento = uphObjetivo > 0 ? Number(cantidadHora) / uphObjetivo : 0;
  let estado = 'PENDIENTE';

  if (uphObjetivo > 0){
    estado = cumplimiento >= 1 ? 'ADELANTADO' : (cumplimiento >= 0.95 ? 'EN TIEMPO' : 'ATRASADO');
  }
  // Cálculo del "Semáforo" de la hora (rojo, verde, azul)
  const objetivoHora = Number(prog.uph);
  let estadoHora = 'NO CUMPLE';
  let colorEstadoHora = 'rojo';

  // Tolerancia: si hacen hasta 5 unidades más del UPH, es verde. Si hacen más de 5 extras, es azul (Supera).
  // Cambiar el "5" en estas líneas si quieres darle mayor tolerancia de error a la planta.
  if (cantidadHora >= objetivoHora && cantidadHora <= (objetivoHora + 5)){
    estadoHora = 'CUMPLE';
    colorEstadoHora = 'verde';
  }
  else if (cantidadHora > (objetivoHora + 5)){
    estadoHora = 'SUPERA';
    colorEstadoHora = 'azul';
  }

  const record = {
    id: uid(), ts: ahora.toISOString(), fecha: fechaISO(ahora), fechaOperativa: obtenerFechaOperativa(ahora), hora: horaTexto(ahora),
    linea, op, acumulado: acumuladoNum,
    usuario: (usuario || '').trim() || 'Operador',
    observacion: (observacion || '').trim(),
    cantidadHora, planAcumulado, diferencia, cumplimiento, estado, estadoHora, colorEstadoHora, uphPlan: prog.uph, producto: prog.producto,
    cajaAnterior, cajaActual, cajaSaldo
  };

  state.historico.push(record);
  if (guardar) guardarHistorico();

  return { ok:true, record, cantidadHora, cumplimiento };
}
async function eliminarRegistroHistorico(idRegistro){
  const idx = state.historico.findIndex(r => r.id === idRegistro);
  if (idx === -1) return { ok: false, message: 'No se encontró la captura seleccionada.' };

  const eliminado = state.historico[idx];
  const lineaNorm = String(eliminado.linea || '').trim().toUpperCase();
  const opNorm = String(eliminado.op || '').trim();

  const registrosOpAntes = state.historico
    .filter(r => String(r.linea || '').trim().toUpperCase() === lineaNorm && String(r.op || '').trim() === opNorm)
    .sort((a, b) => a.ts.localeCompare(b.ts));
  const eraElUltimo = registrosOpAntes.length > 0 && registrosOpAntes[registrosOpAntes.length - 1].id === eliminado.id;

  // 1. Eliminar del Histórico
  state.historico.splice(idx, 1);

  // 2. Recalcular acumulados y diferencias de los registros restantes de la misma OP
  const restantesOp = state.historico
    .filter(r => String(r.linea || '').trim().toUpperCase() === lineaNorm && String(r.op || '').trim() === opNorm)
    .sort((a, b) => a.ts.localeCompare(b.ts));

  let acumuladoCorrido = 0;
  restantesOp.forEach(r => {
    acumuladoCorrido += Number(r.cantidadHora || 0);
    r.acumulado = acumuladoCorrido;
    r.diferencia = r.acumulado - Number(r.planAcumulado || 0);
  });

  // 3. Restaurar "Última Caja" de esta OP
  let ultimaCajaRestaurada = 0;
  if (restantesOp.length === 0) {
    ultimaCajaRestaurada = 0;
  } else {
    const ultimoConCaja = restantesOp.slice().reverse().find(r =>
      r.cajaActual !== null && r.cajaActual !== undefined && !Number.isNaN(Number(r.cajaActual))
    );
    if (ultimoConCaja) {
      ultimaCajaRestaurada = Number(ultimoConCaja.cajaActual);
    } else if (eraElUltimo && eliminado.cajaAnterior !== null && eliminado.cajaAnterior !== undefined && !Number.isNaN(Number(eliminado.cajaAnterior))) {
      ultimaCajaRestaurada = Number(eliminado.cajaAnterior);
    } else {
      ultimaCajaRestaurada = Number(localStorage.getItem(`ultimaCaja_${opNorm}`) || 0);
    }
  }

  localStorage.setItem(`ultimaCaja_${opNorm}`, String(ultimaCajaRestaurada));
  await guardarHistorico();

  return { ok: true, eliminado, ultimaCajaRestaurada };
}
/* ---------------- 8. AGREGACIONES DEL DASHBOARD ---------------- */
function computeDashboard(){
  const fecha = obtenerFechaOperativa(new Date());
  const regsHoy = state.historico.filter(r => obtenerFechaOperativa(r.ts) === fecha);

  const unidadesProducidas = regsHoy.reduce((s,r)=>s+r.cantidadHora, 0);
  const planDelDia = Number(state.totalUnidadesTeoricas) > 0 
    ? Number(state.totalUnidadesTeoricas) 
    : state.programacion.reduce((total, programa) => {
        const cantidad = Number(programa.cantidad);
        return total + (Number.isFinite(cantidad) ? cantidad : 0);
      }, 0);
      
  const cumplimientoGlobal = planDelDia > 0 ? unidadesProducidas/planDelDia : 0;
  const registros = regsHoy.filter(r=>r.op).length;
  
  const ultimosEstadosPorLinea = {};
  regsHoy.forEach(registro => {
    const linea = registro.linea;
    if (!ultimosEstadosPorLinea[linea] || registro.ts > ultimosEstadosPorLinea[linea].ts){
      ultimosEstadosPorLinea[linea] = registro;
    }
  });

  const lineasNoCumplen = Object.values(ultimosEstadosPorLinea).filter(registro => registro.estadoHora === 'NO CUMPLE').length;
  const lineasActivas = new Set(regsHoy.filter(r=>r.cantidadHora>0).map(r=>r.linea)).size;

  const porLinea = LINEAS.map(linea => {
    const regs = regsHoy.filter(r=>r.linea===linea);
    const unidades = regs.reduce((s,r)=>s+r.cantidadHora, 0);
    
    let plan = 0;
    const opsDelDia = [...new Set(regs.map(r => String(r.op)))];
    opsDelDia.forEach(opName => {
      const regsOp = regs.filter(r => String(r.op) === opName).sort((a,b) => a.ts.localeCompare(b.ts));
      if(regsOp.length > 0) {
        plan += regsOp[regsOp.length - 1].planAcumulado;
      }
    });

    const diferencia = unidades - plan;
    const lineaNorm = String(linea || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const prog = state.programacion.find(
      p => String(p.linea || '').trim().toUpperCase().replace(/\s+/g, ' ') === lineaNorm
    );

    let opActiva = '', uphPlan = prog ? prog.uph : 0, uphReal = 0;
    const sinRegistros = !regs.length;
    if (regs.length){
      const ultimo = regs.slice().sort((a,b)=>a.ts.localeCompare(b.ts)).pop();
      opActiva = ultimo.op;
      uphPlan = ultimo.uphPlan;
      uphReal = ultimo.cantidadHora;
    }

    // Cumplimiento exclusivo para la tabla de líneas del Dashboard: UPH real / UPH plan
    const cumplimiento = uphPlan > 0 ? (uphReal / uphPlan) : 0;
    
    let estado = 'SIN REGISTRO';
    if (regs.length){
      const ultimo = regs.slice().sort((a,b)=>a.ts.localeCompare(b.ts)).pop();
      estado = ultimo.estadoHora || 'SIN REGISTRO';
    }

    let inicioReal = null;
    const opBusqueda = opActiva || (prog ? prog.op : '');
    if (opBusqueda) {
      const tramos = state.historialOps.filter(item => item.linea === linea && String(item.op) === String(opBusqueda));
      if (tramos.length > 0) {
        const tramoActivo = tramos.find(t => t.finReal === null) || tramos[tramos.length - 1];
        if (tramoActivo && tramoActivo.inicioReal) {
          inicioReal = tramoActivo.inicioReal;
        }
      }
    }

    return { linea, opActiva, unidades, plan, diferencia, cumplimiento, uphPlan, uphReal, estado,
             sinRegistros, opProgramada: prog ? prog.op : '', inicioReal };
  });

  const horas = [];
  for (let horaOperativa = 14; horaOperativa <= 37; horaOperativa++) {
    const horaReloj = ((horaOperativa % 24) + 24) % 24;
    const registrosHora = regsHoy.filter(registro => horaDeRegistro(registro.hora) === horaReloj);

    const realHora = registrosHora.reduce((total, registro) => total + Number(registro.cantidadHora || 0), 0);
    const planHora = registrosHora.reduce((total, registro) => total + Number(registro.uphPlan || 0), 0);

    horas.push({ hora: horaOperativa, real: realHora, plan: planHora });
  }
  
  return { fecha, unidadesProducidas, planDelDia, cumplimientoGlobal, registros, lineasNoCumplen, lineasActivas, porLinea, horas };
}

/* ---------------- 9. CÁLCULO DE CORTES DE TURNO (DINÁMICO) ---------------- */
function obtenerDefinicionTurnos(fechaObj) {
  const dia = fechaObj.getDay();
  const hora = fechaObj.getHours() + (fechaObj.getMinutes() / 60);
  const esHorarioSabado = (dia === 6 && hora >= 6) || (dia === 0 && hora < 6);
  
  if (esHorarioSabado) {
    return {
      T1: { turno: 'T1', inicio: 6, fin: 13 },
      T2: { turno: 'T2', inicio: 13, fin: 20 },
      T3: { turno: 'T3', inicio: 20, fin: 30 }
    };
  } else {
    return {
      T1: { turno: 'T1', inicio: 6, fin: 14 },
      T2: { turno: 'T2', inicio: 14, fin: 22 },
      T3: { turno: 'T3', inicio: 22, fin: 30 }
    };
  }
}

function obtenerTurnoActual(fechaParam = new Date()){
  const definicion = obtenerDefinicionTurnos(fechaParam);
  const horaReal = fechaParam.getHours() + (fechaParam.getMinutes() / 60);
  const horaOperativa = horaReal < 6 ? horaReal + 24 : horaReal;

  if (horaOperativa >= definicion.T1.inicio && horaOperativa < definicion.T1.fin) return definicion.T1;
  if (horaOperativa >= definicion.T2.inicio && horaOperativa < definicion.T2.fin) return definicion.T2;
  return definicion.T3;
}

function calcularTiempoEfectivoTurno(){
  const ahora = new Date();
  const turno = obtenerTurnoActual(ahora);
  const inicioTurnoReal = turno.inicio >= 24 ? turno.inicio - 24 : turno.inicio;
  const inicioTurnoFecha = new Date(ahora);
  inicioTurnoFecha.setHours(Math.floor(inicioTurnoReal), 0, 0, 0);

  const horaActual = ahora.getHours() + ahora.getMinutes() / 60;
  if (turno.turno === 'T3' && horaActual < 6) {
    inicioTurnoFecha.setDate(inicioTurnoFecha.getDate() - 1);
  }

  const horasTranscurridas = Math.max(0, (ahora - inicioTurnoFecha) / 3600000);
  const descuento = calcularDescuentoAlimentacion('GENERAL', inicioTurnoFecha, ahora);
  return { turno: turno.turno, horasEfectivas: Math.max(0, horasTranscurridas - descuento) };
}

function calcularCorteTurno(opts){
  const datosTurno = calcularTiempoEfectivoTurno(opts);
  const fechaCorte = new Date().toISOString();
  const fechaOperativa = obtenerFechaOperativa(new Date()); 
  const resultado = [];

  const lineasUnicas = [...new Set(state.programacion.map(x => x.linea))];

  let totalProgramado = 0;
  let totalReal = 0;

  lineasUnicas.forEach(function(linea){
    const programado = calcularProgramadoLineaCorte(linea, fechaCorte);
    
    const real = state.historico
      .filter(r => r.linea === linea && r.fechaOperativa === fechaOperativa)
      .reduce((total, r) => total + Number(r.cantidadHora || 0), 0);

    const opActiva = state.programacion.find(p => p.linea === linea && p.iniciada === true && p.cerrada !== true);
    const uphActual = opActiva ? Number(opActiva.uph || 0) : 0;
    const cumplimiento = programado > 0 ? real / programado : (real > 0 ? 1 : 0);

    totalProgramado += programado;
    totalReal += real;

    resultado.push({
      linea, programado: Math.round(programado), uph: uphActual,
      real: Math.round(real), cumplimiento
    });
  });

  return {
    turno: datosTurno.turno, horasEfectivas: datosTurno.horasEfectivas,
    totalProgramado: Math.round(totalProgramado), totalReal: Math.round(totalReal),
    cumplimientoGlobal: totalProgramado > 0 ? totalReal / totalProgramado : 0, detalle: resultado
  };
}

function calcularProgramadoLineaCorte(linea, fechaCorte){
  const corte = new Date(fechaCorte);
  const datosTurno = obtenerTurnoActual(corte);
  const inicioTurnoReal = datosTurno.inicio >= 24 ? datosTurno.inicio - 24 : datosTurno.inicio;

  const inicioTurnoFecha = new Date(corte);
  inicioTurnoFecha.setHours(Math.floor(inicioTurnoReal), 0, 0, 0);
  const horaCorteDecimal = corte.getHours() + (corte.getMinutes() / 60);
  
  if (datosTurno.turno === 'T3' && horaCorteDecimal < 6){
    inicioTurnoFecha.setDate(inicioTurnoFecha.getDate() - 1);
  }

  let totalProgramado = 0;
  let horasTotales = 0;
  let descuentoTotal = 0;

  const tramosLinea = state.historialOps.filter(x => x.linea === linea);

  tramosLinea.forEach(function(tramo){
    if (!tramo.inicioReal) return;

    const inicioReal = new Date(tramo.inicioReal);
    const finReal = tramo.finReal ? new Date(tramo.finReal) : corte;

    let inicioTramo = new Date(inicioReal);
    let finTramo = new Date(finReal);

    if (finTramo <= inicioTurnoFecha) return;
    if (inicioTramo < inicioTurnoFecha) inicioTramo = new Date(inicioTurnoFecha);

    const horas = (finTramo - inicioTramo) / 3600000;
    if (horas <= 0) return;

    horasTotales += horas;
    totalProgramado += horas * Number(tramo.uph || 0);

    descuentoTotal += calcularDescuentoAlimentacion(linea, inicioTramo, finTramo);
  });

  const horasTurnoTranscurridas = (corte - inicioTurnoFecha) / 3600000;
  if (horasTotales > horasTurnoTranscurridas && horasTurnoTranscurridas > 0) {
     totalProgramado = totalProgramado * (horasTurnoTranscurridas / horasTotales);
     horasTotales = horasTurnoTranscurridas;
  }

  if (horasTotales > 0) {
    let horasDescuento = Math.min(descuentoTotal, horasTotales);
    if (horasDescuento > 0) {
       const uphPromedio = totalProgramado / horasTotales;
       totalProgramado -= (horasDescuento * uphPromedio);
    }
  }

  return Math.max(0, totalProgramado);
}