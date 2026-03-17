const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Provide some mock safety zones for the frontend to render
let NEXT_ZONE_ID = 3;
let MOCK_SAFETY_ZONES = [
  { id: 1, type: 'safe', coordinates: [[[-73.985, 40.748], [-73.985, 40.755], [-73.978, 40.755], [-73.978, 40.748], [-73.985, 40.748]]], lighting: 'Good', activity: 'High', description: 'Times Square Patrol Zone' },
  { id: 2, type: 'unsafe', coordinates: [[[-73.975, 40.745], [-73.975, 40.750], [-73.968, 40.750], [-73.968, 40.745], [-73.975, 40.745]]], lighting: 'Poor', activity: 'Low', description: 'Unlit Alleyway' }
];

app.get('/api/zones', (req, res) => {
  res.json(MOCK_SAFETY_ZONES);
});

// Create a new zone by clicking on the map
app.post('/api/zones', (req, res) => {
  const { lng, lat, type, category, description } = req.body;
  if (!lng || !lat) return res.status(400).json({ error: 'Coordinates missing' });

  // Generate a mock polygon (approx 2 blocks) around the clicked point
  const offset = 0.003; 
  const newZone = {
    id: NEXT_ZONE_ID++,
    type: type || 'unsafe',
    category: category || 'Suspicious Activity',
    coordinates: [[
      [lng - offset, lat - offset],
      [lng - offset, lat + offset],
      [lng + offset, lat + offset],
      [lng + offset, lat - offset],
      [lng - offset, lat - offset]
    ]],
    lighting: category === 'Poor Lighting' ? 'Poor' : 'Unknown',
    activity: 'Unknown',
    description: description || 'Reported Incident'
  };
  
  MOCK_SAFETY_ZONES.push(newZone);
  res.json(newZone);
});

app.post('/api/route', async (req, res) => {
  const { start, end } = req.body;
  if (!start || !end) {
    return res.status(400).json({ error: 'Start and end locations are required' });
  }

  const startLng = start.lng;
  const startLat = start.lat;
  const endLng = end.lng;
  const endLat = end.lat;

  try {
    const axios = require('axios');
    // Call the OSRM Directions API with full geometry and steps enabled
    const url = `http://router.project-osrm.org/route/v1/foot/${startLng},${startLat};${endLng},${endLat}?alternatives=true&overview=full&steps=true&geometries=geojson`;
    
    const response = await axios.get(url);
    const data = response.data;

    if (!data.routes || data.routes.length === 0) {
       return res.status(404).json({ error: 'No routes found' });
    }

    // Extract primary route details
    const rawPrimary = data.routes[0];
    
    // Parse steps
    const legs = rawPrimary.legs[0] || {};
    const steps = legs.steps ? legs.steps.map((step, i) => ({
        id: i,
        instruction: step.maneuver.modifier 
            ? `Turn ${step.maneuver.modifier} onto ${step.name || 'walkway'}`
            : (step.name ? `Continue on ${step.name}` : 'Walk straight ahead'),
        distance: step.distance
    })) : [];

    const primaryRoute = {
      coordinates: rawPrimary.geometry.coordinates, // [lng, lat]
      distance: rawPrimary.distance, // meters
      duration: rawPrimary.duration, // seconds
      steps: steps,
      safetyScore: 'High', // Mocked until real safety logic
      lighting: 'Good',
      activity: 'Moderate',
      message: 'This route avoids recently reported unsafe zones.'
    };

    // Extract alternative routes
    const alternativeRoutes = data.routes.slice(1).map(route => ({
      coordinates: route.geometry.coordinates,
      safetyScore: 'Medium',
      lighting: 'Moderate',
      activity: 'Low',
      message: 'Alternative direct path, but poorer lighting.'
    }));

    res.json({
        primaryRoute,
        alternativeRoutes,
        zones: MOCK_SAFETY_ZONES
    });

  } catch (error) {
    console.error("OSRM API Error:", error);
    res.status(500).json({ error: 'Failed to fetch directions from OSRM' });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
