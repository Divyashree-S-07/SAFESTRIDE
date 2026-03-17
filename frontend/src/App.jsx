import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Polyline, Polygon, useMap, useMapEvents, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Shield, Navigation, MapPin, Target, Activity, Zap, Loader2, AlertTriangle, Phone, AlertOctagon, MessageSquareWarning, X } from 'lucide-react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
// Fix Leaflet's default icon missing issue
import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

const API_URL = 'https://safestride-z6cz.onrender.com/api';

// Helper component to change map view dynamically
function ChangeView({ bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [bounds, map]);
  return null;
}

// Hook to handle map clicks for reporting incidents
function ReportMapClick({ isReporting, onMapClick }) {
  useMapEvents({
    click(e) {
      if (isReporting) {
        onMapClick(e.latlng);
      }
    },
  });
  return null;
}

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [loading, setLoading] = useState(false);
  const [routeData, setRouteData] = useState(null);
  const [mapBounds, setMapBounds] = useState(null);
  
  const [zones, setZones] = useState([]);
  const [isReporting, setIsReporting] = useState(false);
  const [showFeed, setShowFeed] = useState(false);
  const [reportLocation, setReportLocation] = useState(null);
  const [reportForm, setReportForm] = useState({ category: 'Poor Lighting', description: '' });

  // Load existing zones on mount
  useEffect(() => {
    axios.get(`${API_URL}/zones`).then(res => setZones(res.data)).catch(console.error);
  }, []);

  const handleSearch = async () => {
    if (!start || !end) return;
    setLoading(true);
    
    try {
      // 1. Geocode Start Location
      const startRes = await axios.get(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(start)}&format=json&limit=1`);
      // 2. Geocode End Location
      const endRes = await axios.get(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(end)}&format=json&limit=1`);
      
      if (!startRes.data.length || !endRes.data.length) {
        alert('One or both locations could not be found. Please try more specific addresses.');
        setLoading(false);
        return;
      }

      const startLat = parseFloat(startRes.data[0].lat);
      const startLng = parseFloat(startRes.data[0].lon);
      const endLat = parseFloat(endRes.data[0].lat);
      const endLng = parseFloat(endRes.data[0].lon);

      const requestData = {
        start: { lng: startLng, lat: startLat },
        end: { lng: endLng, lat: endLat }
      };
      
      const response = await axios.post(`${API_URL}/route`, requestData);
      setRouteData(response.data);
      // Backend provides the latest zones here too if we want them, but we manage them in state
      setZones(response.data.zones || zones);
      
      // Update viewport bounds
      setMapBounds([
        [startLat, startLng],
        [endLat, endLng]
      ]);
      
    } catch (error) {
      console.error('Error fetching route:', error);
      alert('Could not fetch the route. Ensure the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleMapClick = (latlng) => {
    setReportLocation(latlng);
  };

  const handleReportSubmit = async () => {
    if (!reportLocation) return;
    try {
      setLoading(true);
      const res = await axios.post(`${API_URL}/zones`, {
        lat: reportLocation.lat,
        lng: reportLocation.lng,
        type: 'unsafe',
        category: reportForm.category,
        description: reportForm.description
      });
      // Append the newly created zone to our map right away
      setZones([...zones, res.data]);
      setIsReporting(false);
      setReportLocation(null);
      setReportForm({ category: 'Poor Lighting', description: '' });
    } catch (err) {
      console.error("Failed to report zone", err);
      alert("Could not report zone. Ensure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  // Convert GeoJSON coords [lng, lat] to Leaflet [lat, lng]
  const flipCoordinates = (coords) => coords.map(c => [c[1], c[0]]);

  if (!isLoggedIn) {
    return (
      <div className="login-overlay">
        <motion.div 
          className="login-card glass-panel"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <div className="logo-header">
            <Shield size={36} color="#3b82f6" />
            <h1>SafeStride</h1>
          </div>
          <p>Sign in to access secure night-time navigation</p>
          
          <form 
            className="login-form" 
            onSubmit={(e) => { e.preventDefault(); setIsLoggedIn(true); }}
          >
            <div className="form-group">
              <label>Username</label>
              <input 
                type="text" 
                className="input-field" 
                placeholder="Enter username" 
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input 
                type="password" 
                className="input-field" 
                placeholder="Enter password" 
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
            </div>
            
            <button type="submit" className="login-btn">
              Login to SafeStride
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Map Area */}
      <div className="map-container">
        <MapContainer 
          center={[40.748, -73.985]} 
          zoom={14} 
          style={{ width: '100%', height: '100%', cursor: isReporting ? 'crosshair' : 'grab' }}
          zoomControl={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          />

          <ChangeView bounds={mapBounds} />
          <ReportMapClick isReporting={isReporting} onMapClick={handleMapClick} />

          {/* Render Safety Zones */}
          {zones.map(zone => {
            const dangerColor = zone.category === 'Theft/Crime' ? '#ef4444' : '#f59e0b';
            const zoneColor = zone.type === 'safe' ? '#10b981' : dangerColor;
            return (
              <Polygon 
                key={zone.id}
                positions={zone.coordinates[0].map(c => [c[1], c[0]])} 
                pathOptions={{
                  color: zoneColor,
                  fillColor: zoneColor,
                  fillOpacity: zone.type === 'safe' ? 0.15 : 0.3,
                  weight: 1
                }}
              >
                <Popup>
                  <div style={{ color: '#111' }}>
                    <strong>{zone.category || (zone.type === 'safe' ? 'Safe Zone' : 'Avoid Area')}</strong>
                    {zone.description && <p style={{ margin: '4px 0 0' }}>{zone.description}</p>}
                  </div>
                </Popup>
              </Polygon>
            );
          })}

          {/* Render Alternative Routes */}
          {routeData && routeData.alternativeRoutes.map((route, idx) => (
            <Polyline 
              key={`alt-${idx}`}
              positions={flipCoordinates(route.coordinates)}
              pathOptions={{ color: '#71717a', weight: 4, opacity: 0.5, lineCap: 'round', lineJoin: 'round' }}
            />
          ))}

          {/* Render Primary Safe Route */}
          {routeData && (
            <>
              {/* Glow */}
              <Polyline 
                positions={flipCoordinates(routeData.primaryRoute.coordinates)}
                pathOptions={{ color: '#10b981', weight: 12, opacity: 0.2, lineCap: 'round', lineJoin: 'round' }}
              />
              {/* Core Line */}
              <Polyline 
                positions={flipCoordinates(routeData.primaryRoute.coordinates)}
                pathOptions={{ color: '#3b82f6', weight: 6, lineCap: 'round', lineJoin: 'round' }}
              />
            </>
          )}
        </MapContainer>
      </div>

      {/* Floating Action Buttons Right Side */}
      <div className="actions-bar">
        <button className="action-btn sos" title="Emergency SOS" onClick={() => alert("SOS Triggered! Calling Emergency Contacts...")}>
          <Phone size={24} />
        </button>
        <button 
          className={`action-btn report ${isReporting ? 'active' : ''}`} 
          title="Report Unsafe Area"
          onClick={() => setIsReporting(!isReporting)}
        >
          <AlertTriangle size={24} />
        </button>
        <button 
          className={`action-btn feed ${showFeed ? 'active' : ''}`} 
          title="Community Issues Feed"
          onClick={() => setShowFeed(!showFeed)}
        >
          <MessageSquareWarning size={24} />
        </button>
      </div>

      {/* Floating Search Panel */}
      <motion.div 
        className="floating-search-panel glass-panel"
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      >
        <div className="logo-header">
          <Shield size={28} color="#3b82f6" />
          <h1>SafeStride</h1>
        </div>
        
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          {isReporting ? 'Click anywhere on the map to drop a pin and report an issue.' : 'Find the safest walking route at night.'}
        </p>

        {!isReporting && (
          <div className="input-group">
            <div className="route-line"></div>
            
            <div className="input-row">
              <div className="icon-wrapper start">
                <Target size={18} />
              </div>
              <input 
                type="text" 
                className="input-field" 
                placeholder="Current Location" 
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </div>

            <div className="input-row">
              <div className="icon-wrapper end">
                <MapPin size={18} />
              </div>
              <input 
                type="text" 
                className="input-field" 
                placeholder="Where are you going?" 
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
            </div>
            
            <button 
              className="primary-btn" 
              onClick={handleSearch}
              disabled={loading || !start || !end}
              style={{ marginTop: '8px' }}
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : <Shield size={20} />}
              {loading ? 'Analyzing...' : 'Find Safest Route'}
            </button>
          </div>
        )}
      </motion.div>

      {/* Bottom Card for Active Route */}
      <AnimatePresence>
        {routeData && !loading && !isReporting && (
          <motion.div 
            className="floating-bottom-card glass-panel"
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <div className="route-header">
              <div>
                <h2 className="route-title">Safer Route Selected</h2>
                <div className="route-subtitle">
                  <span className="pulse-indicator"></span>
                  {routeData.primaryRoute.message}
                </div>
              </div>
              <span className={`badge ${routeData.primaryRoute.safetyScore.toLowerCase() === 'high' ? 'safe' : ''}`}>
                <Shield size={12} style={{ display: 'inline', marginRight: '4px', position: 'relative', top: '2px' }}/>
                High Safety
              </span>
            </div>

            <div className="stats-grid">
              <div className="stat-box">
                <span className="stat-label">Lighting</span>
                <span className="stat-value high">
                  <Zap size={16} />
                  {routeData.primaryRoute.lighting}
                </span>
              </div>
              <div className="stat-box">
                <span className="stat-label">Activity</span>
                <span className="stat-value medium">
                  <Activity size={16} />
                  {routeData.primaryRoute.activity}
                </span>
              </div>
              <div className="stat-box">
                <span className="stat-label">Distance</span>
                <span className="stat-value">
                  {(routeData.primaryRoute.distance / 1000).toFixed(2)} km
                </span>
              </div>
            </div>

            <div className="steps-list">
               <h4 style={{fontSize: '0.85rem', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px'}}>Directions</h4>
               {routeData.primaryRoute.steps && routeData.primaryRoute.steps.slice(0, 5).map(step => (
                 <div key={step.id} className="step-item">
                    <Navigation size={16} className="step-icon" />
                    <span>{step.instruction} <small style={{color: '#71717a'}}>({Math.round(step.distance)}m)</small></span>
                 </div>
               ))}
               {routeData.primaryRoute.steps && routeData.primaryRoute.steps.length > 5 && (
                 <div className="step-item" style={{color: '#71717a', fontStyle: 'italic'}}>... {routeData.primaryRoute.steps.length - 5} more steps</div>
               )}
            </div>

          </motion.div>
        )}
      </AnimatePresence>

      {/* Community Feed Sidebar */}
      <AnimatePresence>
        {showFeed && (
          <motion.div 
            className="community-feed-panel glass-panel"
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 400, opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            <div className="feed-header">
               <h2>Area Issues Feed</h2>
               <button className="close-btn" onClick={() => setShowFeed(false)}><X size={20}/></button>
            </div>
            
            <button 
              className="primary-btn" 
              style={{ marginBottom: '20px', background: 'var(--color-warning)', color: '#111' }} 
              onClick={() => { setShowFeed(false); setIsReporting(true); }}
            >
               <AlertTriangle size={18} /> Share New Issue
            </button>

            <div className="feed-list">
               {zones.filter(z => z.type !== 'safe').length === 0 ? (
                 <p style={{color: 'var(--text-secondary)', textAlign: 'center', marginTop: '20px'}}>No issues reported.</p>
               ) : (
                 [...zones].filter(z => z.type !== 'safe').reverse().map(zone => (
                   <div className="feed-card" key={zone.id}>
                      <div className="feed-card-header">
                         <span className="feed-category" style={{ color: zone.category === 'Theft/Crime' ? 'var(--color-danger)' : 'var(--color-warning)' }}>
                            {zone.category || 'Avoid Area'}
                         </span>
                      </div>
                      <p className="feed-description">{zone.description || 'No additional details provided.'}</p>
                   </div>
                 ))
               )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Incident Reporting Modal */}
      <AnimatePresence>
        {reportLocation && (
          <motion.div 
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div 
              className="modal-content"
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
            >
              <h3>Report an Issue</h3>
              
              <div className="form-group">
                <label>What's happening?</label>
                <select 
                  className="modal-select"
                  value={reportForm.category}
                  onChange={e => setReportForm({...reportForm, category: e.target.value})}
                >
                  <option value="Poor Lighting">Poor Lighting / Dark Street</option>
                  <option value="Dangerous Road">Dangerous Road / Traffic</option>
                  <option value="Theft/Crime">Theft / Crime Hazard</option>
                  <option value="Suspicious Activity">Suspicious Activity</option>
                  <option value="Other Caution">Other Caution</option>
                </select>
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea 
                  className="modal-textarea"
                  placeholder="Share details to warn others (e.g., 'Streetlight broken near the alley', 'Group of people loitering')..."
                  value={reportForm.description}
                  onChange={e => setReportForm({...reportForm, description: e.target.value})}
                />
              </div>

              <div className="modal-actions">
                <button 
                  className="modal-btn cancel" 
                  onClick={() => {
                    setReportLocation(null);
                    setIsReporting(false);
                  }}
                >
                  Cancel
                </button>
                <button 
                  className="modal-btn submit" 
                  onClick={handleReportSubmit}
                  disabled={loading}
                >
                  {loading ? <Loader2 className="animate-spin" size={20} style={{margin: '0 auto'}}/> : 'Submit Report'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
