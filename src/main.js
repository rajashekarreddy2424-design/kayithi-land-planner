import './style.css'
import './styles/main.css'

import { createToolbar } from './components/Toolbar'
import { createSidebar } from './components/Sidebar'
import { createStatusBar } from './components/StatusBar'

import { createMap } from './map/MapView'

document.getElementById("app").innerHTML=`

${createToolbar()}

<div id="container">

${createSidebar()}

<div id="map"></div>

</div>

${createStatusBar()}

`

createMap("map")