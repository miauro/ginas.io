// script.js

// Calcula y aplica el fondo “progresivo” al slider
function actualizarFondo(slider) {
    const min = +slider.min;
    const max = +slider.max;
    const val = +slider.value;
    const pct = ((val - min) / (max - min)) * 100;
    slider.style.setProperty('--percent', pct + '%');
  }
  
  // Función genérica para vincular slider > campo de texto + fondo
  function vincularSlider(sliderSelector, targetSelector, suffix = '') {
    document.querySelectorAll(sliderSelector).forEach(input => {
      // Inicializa fondo y texto
      actualizarFondo(input);
      const serie = input.closest('.serie');
      serie.querySelector(targetSelector).textContent = input.value + suffix;
  
      // Al mover...
      input.addEventListener('input', e => {
        // 1) Actualiza texto
        serie.querySelector(targetSelector).textContent = e.target.value + suffix;
        // 2) Actualiza fondo
        actualizarFondo(e.target);
      });
    });
  }
  
  // Slider de reps
  vincularSlider('.slider-reps input', '.rep-num');
  
  // Slider de peso
  vincularSlider('.slider-peso input', '.peso-num', 'kg');

  // 4) Enviar los datos al endpoint de Apps Script
function enviarDatos() {
  const hoy = new Date().toISOString().slice(0,10); // "2025-06-19"

  // Recogemos los valores de cada serie
  const reps = [];
  const pesos = [];
  document.querySelectorAll('.serie').forEach(serie => {
    const rep = +serie.querySelector('.rep-num').textContent;
    const peso = parseFloat(serie.querySelector('.peso-num').textContent);
    reps.push(rep);
    pesos.push(peso);
  });

  const payload = { fecha: hoy, reps, pesos };

  fetch('https://script.google.com/macros/s/AKfycbxdYUXEzZ7qSd0RNK_F_Y3XViTvhgM1yQxMGdjoBGOkZK0b00hgaAAoHo0BdYQulKyAug/exec', {
    method: 'POST',
    mode: 'cors',                     // permite CORS
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(res => {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  })
  .then(json => {
    if (json.result === 'success') {
      alert('Datos guardados.');
    } else {
      throw new Error(json.message);
    }
  })
  .catch(err => {
    console.error(err);
    alert('Error guardando: ' + err);
  });
}

// 5) Vincular el botón “Siguiente”
document.querySelector('.siguiente').addEventListener('click', () => {
  enviarDatos();
  // aquí puedes avanzar de pantalla, si tienes lógica de “pasar de serie”
});
