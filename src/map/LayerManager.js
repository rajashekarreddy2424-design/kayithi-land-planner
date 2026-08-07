import L from 'leaflet'

export function classifyLayers(layer) {

    const name =
        layer.feature?.properties?.name ??
        layer.feature?.properties?.Name ??
        ""

    const lower = name.toLowerCase()

    let style = {

        color: "#2E7D32",
        weight: 2,
        fillOpacity: 0.25

    }

    if (lower.includes("boundary")) {

        style = {
            color: "#FFD600",
            weight: 5,
            fillOpacity: 0
        }

    }

    else if (lower.includes("other")) {

        style = {
            color: "#ff0000",
            weight: 3,
            fillOpacity: 0.45
        }

    }

    else if (lower.includes("share")) {

        const colors = [
            "#2962FF",
            "#00ACC1",
            "#26A69A",
            "#66BB6A",
            "#8E24AA",
            "#FF7043"
        ]

        let num = 0

        const match = lower.match(/\d+/)

        if (match)
            num = parseInt(match[0])

        style = {

            color: colors[num % colors.length],

            weight: 3,

            fillOpacity: 0.35

        }

    }

    else if (lower.includes("road")) {

        style = {

            color: "#3E2723",

            weight: 5

        }

    }

    if (layer.setStyle)
        layer.setStyle(style)

}