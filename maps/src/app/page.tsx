"use client";

import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Activity, Clock, Flame, Footprints, Navigation, MapPin, Locate } from 'lucide-react';

// Add Leaflet type declarations
declare global {
  interface Window {
    L: any;
  }
}

const RunningTrackerApp = () => {
  const [mapLoaded, setMapLoaded] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [destination, setDestination] = useState<[number, number] | null>(null);
  const [distance, setDistance] = useState(0);
  const [time, setTime] = useState(0);
  const [calories, setCalories] = useState(0);
  const [routeInstructions, setRouteInstructions] = useState<string[]>([]);
  const [isSelectingDestination, setIsSelectingDestination] = useState(false);
  const mapInitializedRef = useRef(false);
  const mapInstanceRef = useRef<any>(null);
  const routeLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);

  useEffect(() => {
    // Only run on client side
    if (typeof window === 'undefined') return;

    // Check if Leaflet is already loaded
    if (window.L) {
      setMapLoaded(true);
      return;
    }

    let link: HTMLLinkElement | null = document.createElement('link');
    let script: HTMLScriptElement | null = document.createElement('script');

    link.rel = 'stylesheet';
    link.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
    
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js';
    script.async = true;

    const handleScriptLoad = () => {
      if (window.L) {
        setMapLoaded(true);
      }
    };

    script.onload = handleScriptLoad;
    script.onerror = () => {
      console.error('Error loading Leaflet');
      setMapLoaded(false);
    };

    document.head.appendChild(link);
    document.body.appendChild(script);

    return () => {
      // Cleanup
      if (link && document.head.contains(link)) {
        document.head.removeChild(link);
      }
      if (script && document.body.contains(script)) {
        document.body.removeChild(script);
      }
      link = null;
      script = null;
      
      // Cleanup map
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch (error) {
          console.log('Error cleaning map:', error);
        }
        mapInstanceRef.current = null;
      }
      mapInitializedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (mapLoaded && !mapInitializedRef.current && window.L) {
      initMap();
    }
  }, [mapLoaded]);

  const initMap = () => {
    const L = window.L;
    if (!L) {
      console.error('Leaflet not available');
      return;
    }

    const mapContainer = document.getElementById('leaflet-map-container');
    if (!mapContainer) {
      console.error('Map element not found');
      return;
    }

    // Clear map container
    mapContainer.innerHTML = '';

    try {
      mapInitializedRef.current = true;

      const map = L.map('leaflet-map-container', {
        zoomControl: false,
        attributionControl: false
      }).setView([3.4516, -76.5320], 15);

      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);

      // Layers for markers and routes
      markersLayerRef.current = L.layerGroup().addTo(map);
      routeLayerRef.current = L.layerGroup().addTo(map);

      // Get user location first
      getUserLocation();

      // Event listener for map clicks
      map.on('click', (e: any) => {
        console.log('✅ Map clicked at:', e.latlng);
        if (isSelectingDestination && userLocation) {
          console.log('🎯 Creating route to:', e.latlng);
          const clickedLocation: [number, number] = [e.latlng.lat, e.latlng.lng];
          setDestination(clickedLocation);
          calculateRoute(clickedLocation);
          setIsSelectingDestination(false);
        }
      });

      // Fix map sizing
      setTimeout(() => {
        map.invalidateSize();
      }, 100);

    } catch (error) {
      console.error('Error initializing map:', error);
      mapInitializedRef.current = false;
    }
  };

  const getUserLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      console.error('Geolocation not supported');
      const defaultLocation: [number, number] = [3.4516, -76.5320];
      setUserLocation(defaultLocation);
      if (mapInstanceRef.current) addUserMarker(defaultLocation);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLoc: [number, number] = [
          position.coords.latitude,
          position.coords.longitude
        ];
        console.log('📍 User location:', userLoc);
        setUserLocation(userLoc);

        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView(userLoc, 15);
          addUserMarker(userLoc);
        }
      },
      (error) => {
        console.error('Error getting location:', error);
        const defaultLocation: [number, number] = [3.4516, -76.5320];
        setUserLocation(defaultLocation);
        if (mapInstanceRef.current) addUserMarker(defaultLocation);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  };

  const addUserMarker = (location: [number, number]) => {
    const L = window.L;
    if (!L || !markersLayerRef.current) return;

    // Clear existing markers first
    markersLayerRef.current.clearLayers();

    const userIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div class="bg-green-500 w-4 h-4 rounded-full border-2 border-white shadow-lg"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });

    L.marker(location, { icon: userIcon })
      .addTo(markersLayerRef.current)
      .bindPopup('Your current location')
      .openPopup();
  };

  const startDestinationSelection = () => {
    if (!userLocation) {
      alert('First we need your location. Please allow location access.');
      getUserLocation();
      return;
    }
    console.log('🎯 Activating destination selection mode');
    setIsSelectingDestination(true);
    setRouteInstructions(['🗺️ Click on the map to select your destination']);
  };

  const calculateRoute = (destination: [number, number]) => {
    if (!userLocation) {
      console.error('❌ No user location');
      return;
    }

    const L = window.L;
    if (!L) {
      console.error('❌ Leaflet not available');
      return;
    }

    console.log('🔄 Calculating route from:', userLocation, 'to:', destination);

    // Clear previous route
    if (routeLayerRef.current) routeLayerRef.current.clearLayers();
    if (markersLayerRef.current) markersLayerRef.current.clearLayers();

    // Add user marker
    addUserMarker(userLocation);

    // Add destination marker
    const destinationIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div class="bg-red-500 w-4 h-4 rounded-full border-2 border-white shadow-lg"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });

    L.marker(destination, { icon: destinationIcon })
      .addTo(markersLayerRef.current)
      .bindPopup('Selected destination');

    // Create direct route
    const route = [userLocation, destination];
    const polyline = L.polyline(route, {
      color: '#F59E0B',
      weight: 5,
      opacity: 0.9,
      lineJoin: 'round',
      lineCap: 'round'
    }).addTo(routeLayerRef.current);

    const routeDistance = calculateDistance(userLocation[0], userLocation[1], destination[0], destination[1]);
    const estimatedTime = Math.round(routeDistance * 12);
    const estimatedCalories = Math.round(routeDistance * 70);

    setDistance(parseFloat(routeDistance.toFixed(2)));
    setTime(estimatedTime);
    setCalories(estimatedCalories);

    generateDetailedInstructions(userLocation, destination, routeDistance);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.fitBounds(polyline.getBounds(), { padding: [50, 50] });
    }

    console.log('✅ Route created successfully. Distance:', routeDistance, 'km');
  };

  const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a =
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const generateDetailedInstructions = (start: [number, number], end: [number, number], distance: number) => {
    const instructions = [
      "📍 Start from your current location",
      "🧭 Follow the yellow marked route",
      `📏 Total distance: ${distance.toFixed(2)} km`,
      `⏱️ Estimated time: ${Math.round(distance * 12)} minutes`,
      `🔥 Estimated calories: ${Math.round(distance * 70)} cal`,
      "🏁 You will arrive at your destination marked in red"
    ];
    setRouteInstructions(instructions);
  };

  const clearRoute = () => {
    console.log('🗑️ Clearing route');
    setDestination(null);
    setDistance(0);
    setTime(0);
    setCalories(0);
    setRouteInstructions([]);
    setIsSelectingDestination(false);

    if (routeLayerRef.current) routeLayerRef.current.clearLayers();
    if (markersLayerRef.current) markersLayerRef.current.clearLayers();

    if (userLocation) addUserMarker(userLocation);
    if (mapInstanceRef.current && userLocation) mapInstanceRef.current.setView(userLocation, 15);
  };

  const refreshLocation = () => {
    console.log('🔄 Updating location');
    getUserLocation();
    if (destination) calculateRoute(destination);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-100 via-amber-50 to-yellow-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
          {/* MAIN CONTAINER */}
          <div className="relative h-96 bg-gray-100">
            
            {/* MAP CONTAINER */}
            <div 
              id="leaflet-map-container" 
              className="w-full h-full bg-slate-50"
              style={{ position: 'relative', zIndex: 1 }}
            >
              {!mapLoaded && (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-gray-500 flex flex-col items-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mb-2"></div>
                    <span>Loading map...</span>
                  </div>
                </div>
              )}
            </div>

            {/* BUTTONS IN SEPARATE LAYER */}
            
            {/* Back button */}
            <div className="absolute top-4 left-4 z-30" style={{ pointerEvents: 'auto' }}>
              <button className="bg-white rounded-full p-2 shadow-lg hover:shadow-xl transition-shadow duration-200">
                <ArrowLeft className="w-4 h-4 text-gray-700" />
              </button>
            </div>

            {/* Distance badge */}
            {distance > 0 && (
              <div className="absolute bottom-4 left-4 z-30" style={{ pointerEvents: 'none' }}>
                <div className="bg-amber-500 text-white px-4 py-2 rounded-full font-bold text-lg shadow-lg">
                  {distance.toFixed(2)} <span className="text-sm font-normal">Km</span>
                </div>
              </div>
            )}

            {/* MAIN CONTROLS */}
            <div className="absolute top-4 right-4 z-30 flex flex-col gap-1" style={{ pointerEvents: 'auto' }}>
              <button 
                onClick={refreshLocation}
                className="bg-green-500 text-white rounded-full p-2 shadow-lg hover:shadow-xl transition-all duration-200 hover:bg-green-600"
                title="Update my location"
              >
                <Locate className="w-4 h-4" />
              </button>
              <button 
                onClick={startDestinationSelection}
                className={`rounded-full p-2 shadow-lg hover:shadow-xl transition-all duration-200 ${
                  isSelectingDestination 
                    ? 'bg-yellow-500 text-white hover:bg-yellow-600 animate-pulse' 
                    : 'bg-blue-500 text-white hover:bg-blue-600'
                }`}
                title="Select destination"
              >
                <MapPin className="w-4 h-4" />
              </button>
              <button 
                onClick={clearRoute}
                className="bg-red-500 text-white rounded-full p-2 shadow-lg hover:shadow-xl transition-all duration-200 hover:bg-red-600"
                title="Clear route"
              >
                <Navigation className="w-4 h-4" />
              </button>
            </div>

            {/* Selection indicator */}
            {isSelectingDestination && (
              <div className="absolute top-16 right-4 z-30" style={{ pointerEvents: 'none' }}>
                <div className="bg-yellow-500 text-white px-3 py-1 rounded-full text-xs font-semibold shadow-lg animate-pulse max-w-48">
                  🗺️ CLICK ON THE MAP
                </div>
              </div>
            )}

            {/* Route instructions */}
            {routeInstructions.length > 0 && (
              <div className="absolute bottom-16 left-4 right-4 z-30" style={{ pointerEvents: 'none' }}>
                <div className="bg-white rounded-2xl p-3 shadow-lg max-h-28 overflow-y-auto">
                  <h4 className="text-xs font-semibold text-gray-800 mb-1 flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-blue-500" />
                    Instructions:
                  </h4>
                  <div className="text-xs text-gray-600 space-y-0.5">
                    {routeInstructions.map((instruction, index) => (
                      <div key={index} className="flex items-start gap-1">
                        <span className="text-amber-500 mt-0.5 text-xs">•</span>
                        <span className="text-xs">{instruction}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Status indicators */}
          {!userLocation && (
            <div className="bg-blue-50 border-b border-blue-200 px-6 py-3">
              <p className="text-blue-700 text-sm text-center flex items-center justify-center gap-2">
                <Locate className="w-4 h-4" />
                Detecting your location...
              </p>
            </div>
          )}

          {userLocation && !destination && !isSelectingDestination && (
            <div className="bg-green-50 border-b border-green-200 px-6 py-3">
              <p className="text-green-700 text-sm text-center flex items-center justify-center gap-2">
                <MapPin className="w-4 h-4" />
                Press the blue button to select destination
              </p>
            </div>
          )}

          {isSelectingDestination && (
            <div className="bg-yellow-50 border-b border-yellow-200 px-6 py-3">
              <p className="text-yellow-700 text-sm text-center flex items-center justify-center gap-2">
                <MapPin className="w-4 h-4" />
                <span className="font-bold">SELECTION MODE ACTIVE:</span> Click on the map to choose your destination
              </p>
            </div>
          )}

          {/* Progress section */}
          <div className="bg-gray-900 px-6 py-5 flex items-center gap-4">
            <div className="bg-gray-800 p-3 rounded-2xl">
              <Footprints className="w-8 h-8 text-white" strokeWidth={2.5} />
            </div>
            <div className="flex-1">
              <h3 className="text-white font-semibold text-lg">Running</h3>
              <p className="text-gray-400 text-sm">3000 meters per day</p>
              <div className="mt-2 bg-gray-800 rounded-full h-2 overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-amber-500 to-orange-500 h-full transition-all duration-500 ease-out" 
                  style={{ width: `${Math.min((distance / 3) * 100, 100)}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Statistics */}
          <div className="p-6 pb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Today</h2>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-gray-50 rounded-2xl p-5 text-center hover:bg-gray-100 transition-colors duration-200 cursor-pointer">
                <div className="flex justify-center mb-3">
                  <div className="bg-blue-100 p-2 rounded-xl">
                    <Activity className="w-6 h-6 text-blue-600" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-gray-900">{distance.toFixed(2)}</p>
                <p className="text-xs text-gray-500 mt-1">Kilometer</p>
              </div>
              <div className="bg-gray-50 rounded-2xl p-5 text-center hover:bg-gray-100 transition-colors duration-200 cursor-pointer">
                <div className="flex justify-center mb-3">
                  <div className="bg-teal-100 p-2 rounded-xl">
                    <Clock className="w-6 h-6 text-teal-600" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-gray-900">{time}</p>
                <p className="text-xs text-gray-500 mt-1">minutes</p>
              </div>
              <div className="bg-gray-50 rounded-2xl p-5 text-center hover:bg-gray-100 transition-colors duration-200 cursor-pointer">
                <div className="flex justify-center mb-3">
                  <div className="bg-orange-100 p-2 rounded-xl">
                    <Flame className="w-6 h-6 text-orange-600" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-gray-900">{calories}</p>
                <p className="text-xs text-gray-500 mt-1">Calories</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RunningTrackerApp;