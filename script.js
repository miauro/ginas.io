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
  