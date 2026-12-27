const weatherDataEl = document.getElementById("weather-data");
const locationEl = weatherDataEl.querySelector(".location");
const iconEl = weatherDataEl.querySelector(".icon");
const temperatureEl = weatherDataEl.querySelector(".temperature");
const descriptionEl = weatherDataEl.querySelector(".description");
const detailsEl = weatherDataEl.querySelector(".details");
const cityInputEl = document.getElementById("city-input");
const formEl = document.getElementById("weather-form");
const submitBtn = document.getElementById("submit-btn");

const WMO_WEATHER = {
  0: { label: "Clear sky", icon: "☀️" },
  1: { label: "Mainly clear", icon: "🌤️" },
  2: { label: "Partly cloudy", icon: "⛅" },
  3: { label: "Overcast", icon: "☁️" },
  45: { label: "Fog", icon: "🌫️" },
  48: { label: "Depositing rime fog", icon: "🌫️" },
  51: { label: "Light drizzle", icon: "🌦️" },
  53: { label: "Moderate drizzle", icon: "🌦️" },
  55: { label: "Dense drizzle", icon: "🌧️" },
  56: { label: "Light freezing drizzle", icon: "🌧️" },
  57: { label: "Dense freezing drizzle", icon: "🌧️" },
  61: { label: "Slight rain", icon: "🌦️" },
  63: { label: "Moderate rain", icon: "🌧️" },
  65: { label: "Heavy rain", icon: "🌧️" },
  66: { label: "Light freezing rain", icon: "🌧️" },
  67: { label: "Heavy freezing rain", icon: "🌧️" },
  71: { label: "Slight snowfall", icon: "🌨️" },
  73: { label: "Moderate snowfall", icon: "🌨️" },
  75: { label: "Heavy snowfall", icon: "❄️" },
  77: { label: "Snow grains", icon: "❄️" },
  80: { label: "Slight rain showers", icon: "🌦️" },
  81: { label: "Moderate rain showers", icon: "🌧️" },
  82: { label: "Violent rain showers", icon: "⛈️" },
  85: { label: "Slight snow showers", icon: "🌨️" },
  86: { label: "Heavy snow showers", icon: "❄️" },
  95: { label: "Thunderstorm", icon: "⛈️" },
  96: { label: "Thunderstorm with slight hail", icon: "⛈️" },
  99: { label: "Thunderstorm with heavy hail", icon: "⛈️" },
};

const showMessage = (message, isError = false) => {
  locationEl.textContent = "";
  iconEl.textContent = "";
  temperatureEl.textContent = "";
  descriptionEl.textContent = message;
  descriptionEl.classList.toggle("is-error", isError);
  detailsEl.replaceChildren();
};

const renderDetails = (items) => {
  detailsEl.replaceChildren(
    ...items.map(({ label, value }) => {
      const card = document.createElement("div");
      const labelSpan = document.createElement("span");
      const valueStrong = document.createElement("strong");
      labelSpan.textContent = label;
      valueStrong.textContent = value;
      card.append(labelSpan, valueStrong);
      return card;
    })
  );
};

const getWeatherData = async (cityValue) => {
  const city = cityValue.trim();
  if (!city) {
    showMessage("Please enter a city name.", true);
    cityInputEl.focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Loading...";
  showMessage("Fetching live weather...");

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) throw new Error("Location lookup failed. Please try again.");

    const geoData = await geoRes.json();
    const place = geoData.results?.[0];
    if (!place) {
      showMessage(`City "${city}" not found. Try another spelling.`, true);
      return;
    }

    const weatherRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&wind_speed_unit=ms`
    );
    if (!weatherRes.ok) throw new Error("Weather service unavailable. Please try again.");

    const weatherData = await weatherRes.json();
    const current = weatherData.current;
    if (!current) throw new Error("Incomplete weather data received.");

    const info = WMO_WEATHER[current.weather_code] || { label: "Current conditions", icon: "🌡️" };
    const placeParts = [place.name, place.admin1, place.country].filter(Boolean);

    locationEl.textContent = placeParts.join(", ");
    iconEl.textContent = info.icon;
    temperatureEl.textContent = `${Math.round(current.temperature_2m)}°C`;
    descriptionEl.classList.remove("is-error");
    descriptionEl.textContent = info.label;

    renderDetails([
      { label: "Feels like", value: `${Math.round(current.apparent_temperature)}°C` },
      { label: "Humidity", value: `${current.relative_humidity_2m}%` },
      { label: "Wind speed", value: `${current.wind_speed_10m.toFixed(1)} m/s` },
    ]);
  } catch (error) {
    showMessage(error.message || "An error happened, please try again later.", true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Get Weather";
  }
};

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  getWeatherData(cityInputEl.value);
});
