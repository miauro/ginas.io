// — Slider “progresivo”
function actualizarFondo(slider) {
  const min = +slider.min, max = +slider.max, val = +slider.value;
  const pct = ((val - min) / (max - min)) * 100;
  slider.style.setProperty('--percent', pct + '%');
}

function vincularSlider(sel, tgt, suf = '') {
  document.querySelectorAll(sel).forEach(input => {
    actualizarFondo(input);
    const serie = input.closest('.serie');
    serie.querySelector(tgt).textContent = input.value + suf;
    input.addEventListener('input', e => {
      serie.querySelector(tgt).textContent = e.target.value + suf;
      actualizarFondo(e.target);
    });
  });
}

vincularSlider('.slider-reps input', '.rep-num');
vincularSlider('.slider-peso input', '.peso-num', 'kg');

// — Fecha local en formato YYYY-MM-DD
function getLocalYYYYMMDD() {
  const d  = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

// — Envío a Apps Script
function enviarDatos() {
  const hoy = getLocalYYYYMMDD();
  const reps  = [], pesos = [];
  document.querySelectorAll('.serie').forEach(serie => {
    reps.push(+serie.querySelector('.rep-num').textContent);
    pesos.push(parseFloat(serie.querySelector('.peso-num').textContent));
  });

  google.script.run
    .withSuccessHandler(() => alert('Datos guardados'))
    .withFailureHandler(err => alert('Error: ' + err.message))
    .guardarSesion({ fecha: hoy, reps, pesos });
}

// Asocia el envío al botón
document.querySelector('.siguiente')
        .addEventListener('click', enviarDatos);

// — Mostrar último registro al cargar —
window.addEventListener('DOMContentLoaded', () => {
  google.script.run
    .withSuccessHandler(data => {
      document.querySelector('.last-rep-1')   .textContent = data.reps[0];
      document.querySelector('.last-weight-1').textContent = data.pesos[0];
      document.querySelector('.last-rep-2')   .textContent = data.reps[1];
      document.querySelector('.last-weight-2').textContent = data.pesos[1];
      document.querySelector('.last-rep-3')   .textContent = data.reps[2];
      document.querySelector('.last-weight-3').textContent = data.pesos[2];
    })
    .getLastSession();
});
