// Coordinates are fractions of the square, so preview and JPEG use the same crop.
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function fitCrop(ratio, zoom = 1, x = 0, y = 0) {
  const fit = Math.min(ratio, 1 / ratio)
  zoom = clamp(zoom, fit, 4)
  const width = Math.max(1, ratio) * zoom
  const height = Math.max(1, 1 / ratio) * zoom
  const limitX = Math.abs(width - 1) / 2
  const limitY = Math.abs(height - 1) / 2
  return { ratio, zoom, width, height, x: clamp(x, -limitX, limitX), y: clamp(y, -limitY, limitY) }
}

function zoomCrop(crop, factor) {
  const next = fitCrop(crop.ratio, crop.zoom * factor)
  const scale = next.zoom / crop.zoom
  return fitCrop(crop.ratio, next.zoom, crop.x * scale, crop.y * scale)
}

function touchPosition(points) {
  const first = points[0]
  if (!first) return null
  // WeChat canvas touches use canvas-local x/y. RN responder touches use pageX/pageY.
  const ax = first.pageX ?? first.x
  const ay = first.pageY ?? first.y
  const second = points[1]
  if (!second) return { x: ax, y: ay, distance: 0 }
  const bx = second.pageX ?? second.x
  const by = second.pageY ?? second.y
  return {
    x: (ax + bx) / 2,
    y: (ay + by) / 2,
    distance: Math.hypot(ax - bx, ay - by),
  }
}

function moveCrop(crop, previous, current, side) {
  if (!previous || !current || Boolean(previous.distance) !== Boolean(current.distance)) return crop
  const scaled = previous.distance ? zoomCrop(crop, current.distance / previous.distance) : crop
  return fitCrop(crop.ratio, scaled.zoom, scaled.x + (current.x - previous.x) / side,
    scaled.y + (current.y - previous.y) / side)
}

module.exports = { fitCrop, zoomCrop, touchPosition, moveCrop }
