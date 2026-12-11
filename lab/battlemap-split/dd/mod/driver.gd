# E9 export driver. Each queue entry: {"map": abs path, "png": abs path, "uvtt": abs path or "", "ppi": int}.
# State: queue.state.json {"i": index}. Log: driver.log. All beside the queue file.
var script_class = "tool"

var base = OS.get_environment("HOME") + "/.local/share/battlemap-split/e9/"
var queue = []
var i = 0
var phase = "idle"     # idle -> png -> uvtt -> next
var target = ""
var last_size = -1
var stable = 0
var waited = 0.0
var opened_for = ""

func log_line(msg):
	var f = File.new()
	if f.file_exists(base + "driver.log"):
		f.open(base + "driver.log", File.READ_WRITE)
		f.seek_end()
	else:
		f.open(base + "driver.log", File.WRITE)
	f.store_line(str(OS.get_unix_time()) + " " + msg)
	f.close()

func read_json(path):
	var f = File.new()
	if not f.file_exists(path):
		return null
	f.open(path, File.READ)
	var r = parse_json(f.get_as_text())
	f.close()
	return r

func save_state():
	var f = File.new()
	f.open(base + "queue.state.json", File.WRITE)
	f.store_string(to_json({"i": i}))
	f.close()

func start():
	queue = read_json(base + "queue.json")
	if queue == null:
		queue = []
	var st = read_json(base + "queue.state.json")
	i = int(st["i"]) if st != null else 0
	var cur = Global.Editor.CurrentMapFile
	log_line("start map=" + str(cur) + " i=" + str(i) + "/" + str(queue.size()))
	phase = "idle"
	if i < queue.size() and cur == queue[i]["map"]:
		begin_export("png", 0, queue[i]["png"])

func begin_export(p, mode, path):
	var d = Directory.new()
	if d.file_exists(path):
		d.remove(path)
	phase = p
	target = path
	last_size = -1
	stable = 0
	waited = 0.0
	log_line("export " + p + " -> " + path + " ppi=" + str(queue[i]["ppi"]))
	Global.Exporter.Start(mode, int(queue[i]["ppi"]), path)

func file_size(path):
	var f = File.new()
	if not f.file_exists(path):
		return -1
	if f.open(path, File.READ) != OK:
		return -1
	var n = f.get_len()
	f.close()
	return n

func update(delta):
	if phase == "idle" or phase == "done":
		return
	waited += delta
	if phase == "png" or phase == "uvtt":
		var n = file_size(target)
		if n > 0 and n == last_size:
			stable += 1
		else:
			stable = 0
		last_size = n
		if stable >= 30:
			log_line("wrote " + target + " bytes=" + str(n) + " after " + str(waited) + "s")
			if phase == "png" and str(queue[i].get("uvtt", "")) != "":
				begin_export("uvtt", 3, queue[i]["uvtt"])
			else:
				phase = "next"
		elif waited > 600.0:
			log_line("TIMEOUT " + phase + " " + target)
			phase = "next"
	elif phase == "next":
		i += 1
		save_state()
		if i < queue.size():
			phase = "opening"
			log_line("open " + queue[i]["map"])
			Global.Editor.ForceOpenMap(queue[i]["map"])
		else:
			phase = "done"
			log_line("DONE")
