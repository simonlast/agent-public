#!/usr/bin/env node

const args = process.argv.slice(2);
const cmd = args[0];

const usage = `usage:
  npm run homectl -- entities [--domain DOMAIN]
  npm run homectl -- get ENTITY_ID
  npm run homectl -- call DOMAIN SERVICE --data '{"entity_id":"..."}'
  npm run homectl -- climate-set --entity ENTITY_ID --temperature NUMBER
  npm run homectl -- light-set --entity ENTITY_ID (--on|--off) [--brightness 0-255]
  npm run homectl -- scene --entity ENTITY_ID
  npm run homectl -- camera-snapshot --entity ENTITY_ID --path /absolute/path.jpg
`;

const baseUrl = process.env.HA_BASE_URL;
const token = process.env.HA_TOKEN;

const getArg = (name) => {
  const i = args.indexOf(name);
  if (i === -1 || i + 1 >= args.length) return undefined;
  return args[i + 1];
};

const hasFlag = (name) => args.includes(name);

const request = async (method, path, body) => {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!res.ok) {
    const details = await res.text();
    throw new Error(`${method} ${path} failed (${res.status}): ${details}`);
  }
  return res.status === 204 ? null : res.json();
};

const celsiusFromFahrenheit = (fahrenheit) => (fahrenheit - 32) * (5 / 9);
const roundToTenth = (value) => Math.round(value * 10) / 10;

const normalizeClimateTemperature = async (entityId, requestedTemperature) => {
  const state = await request("GET", `/api/states/${encodeURIComponent(entityId)}`);
  const minTemp = Number(state?.attributes?.min_temp);
  const maxTemp = Number(state?.attributes?.max_temp);

  if (Number.isFinite(minTemp) && Number.isFinite(maxTemp)) {
    if (requestedTemperature >= minTemp && requestedTemperature <= maxTemp) {
      return requestedTemperature;
    }

    // Common mismatch: user provides Fahrenheit while HA expects Celsius.
    if (
      requestedTemperature > maxTemp &&
      requestedTemperature <= 120 &&
      minTemp >= 0 &&
      maxTemp <= 45
    ) {
      const converted = roundToTenth(celsiusFromFahrenheit(requestedTemperature));
      if (converted >= minTemp && converted <= maxTemp) {
        console.error(
          `interpreting ${requestedTemperature} as Fahrenheit and converting to ${converted}C for ${entityId}`
        );
        return converted;
      }
    }

    throw new Error(
      `requested temperature ${requestedTemperature} is outside accepted range ${minTemp}-${maxTemp} for ${entityId}`
    );
  }

  return requestedTemperature;
};

const print = (value) => {
  console.log(JSON.stringify(value, null, 2));
};

if (!cmd || cmd === "-h" || cmd === "--help") {
  console.error(usage);
  process.exit(cmd ? 0 : 1);
}

if (!baseUrl || !token) {
  console.error("HA_BASE_URL and HA_TOKEN are required");
  process.exit(1);
}

try {
  if (cmd === "entities") {
    const domain = getArg("--domain");
    const all = await request("GET", "/api/states");
    const filtered = domain ? all.filter((s) => String(s.entity_id).startsWith(`${domain}.`)) : all;
    const compact = filtered.map((s) => ({
      entity_id: s.entity_id,
      state: s.state,
      friendly_name: s.attributes?.friendly_name ?? null
    }));
    print(compact);
    process.exit(0);
  }

  if (cmd === "get") {
    const entity = args[1];
    if (!entity) throw new Error("get requires ENTITY_ID");
    const state = await request("GET", `/api/states/${encodeURIComponent(entity)}`);
    print(state);
    process.exit(0);
  }

  if (cmd === "call") {
    const domain = args[1];
    const service = args[2];
    const dataRaw = getArg("--data") ?? "{}";
    if (!domain || !service) throw new Error("call requires DOMAIN SERVICE");
    const data = JSON.parse(dataRaw);
    const result = await request("POST", `/api/services/${domain}/${service}`, data);
    print(result);
    process.exit(0);
  }

  if (cmd === "climate-set") {
    const entity = getArg("--entity");
    const tempRaw = getArg("--temperature");
    if (!entity || !tempRaw) throw new Error("climate-set requires --entity and --temperature");
    const temperature = Number.parseFloat(tempRaw);
    if (!Number.isFinite(temperature)) throw new Error(`invalid temperature: ${tempRaw}`);
    const normalizedTemperature = await normalizeClimateTemperature(entity, temperature);
    const result = await request("POST", "/api/services/climate/set_temperature", {
      entity_id: entity,
      temperature: normalizedTemperature
    });
    print(result);
    process.exit(0);
  }

  if (cmd === "light-set") {
    const entity = getArg("--entity");
    const brightnessRaw = getArg("--brightness");
    const isOn = hasFlag("--on");
    const isOff = hasFlag("--off");
    if (!entity) throw new Error("light-set requires --entity");
    if (isOn === isOff) throw new Error("light-set requires exactly one of --on or --off");
    if (isOff && brightnessRaw) throw new Error("--brightness is only valid with --on");

    const data = { entity_id: entity };
    if (brightnessRaw !== undefined) {
      const brightness = Number.parseInt(brightnessRaw, 10);
      if (!Number.isFinite(brightness) || brightness < 0 || brightness > 255) {
        throw new Error("--brightness must be an integer 0-255");
      }
      data.brightness = brightness;
    }

    const service = isOn ? "turn_on" : "turn_off";
    const result = await request("POST", `/api/services/light/${service}`, data);
    print(result);
    process.exit(0);
  }

  if (cmd === "scene") {
    const entity = getArg("--entity");
    if (!entity) throw new Error("scene requires --entity");
    const result = await request("POST", "/api/services/scene/turn_on", { entity_id: entity });
    print(result);
    process.exit(0);
  }

  if (cmd === "camera-snapshot") {
    const entity = getArg("--entity");
    const path = getArg("--path");
    if (!entity || !path) throw new Error("camera-snapshot requires --entity and --path");
    const result = await request("POST", "/api/services/camera/snapshot", {
      entity_id: entity,
      filename: path
    });
    print(result);
    process.exit(0);
  }

  throw new Error(`unknown command: ${cmd}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(usage);
  process.exit(1);
}
