export function attachPopup(layer) {

    if (!layer.feature)
        return

    const props = layer.feature.properties || {}

    let html =

        `<h3>${props.name ?? "Unnamed Feature"}</h3>`

    html += "<table>"

    Object.keys(props).forEach(key => {

        html +=

            `<tr>
                <td><b>${key}</b></td>
                <td>${props[key]}</td>
            </tr>`

    })

    html += "</table>"

    layer.bindPopup(html)

}