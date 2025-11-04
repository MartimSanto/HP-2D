extends Control
@onready var selected_1: Label = $VBoxContainer/Status/Selected1
@onready var selected_2: Label = $VBoxContainer2/Status/Selected2

@onready var forcaStickada_1: ProgressBar = $VBoxContainer/ForcaStickada_1
@onready var forcaSticakda_1_label: Label = $VBoxContainer/ForcaStickada_1/Label

@onready var stamina_maximatempo_1: ProgressBar = $VBoxContainer/Staminamaxima_1
@onready var stamina_maximatempo_1_Label: Label = $VBoxContainer/Staminamaxima_1/Label

@onready var stamina_dren_1: ProgressBar = $VBoxContainer/Stamina_dren_1
@onready var stamina_dren_1_label: Label = $VBoxContainer/Stamina_dren_1/Label


@onready var velocidade_1: ProgressBar = $VBoxContainer/velocidade_1
@onready var velocidade_1_label: Label = $VBoxContainer/velocidade_1/Label

@onready var base_1: ProgressBar = $VBoxContainer/base_1
@onready var base_1_label: Label = $VBoxContainer/base_1/Label


@onready var forca_stickada_2: ProgressBar = $VBoxContainer2/ForcaStickada_2
@onready var staminamaxima_2: ProgressBar = $VBoxContainer2/Staminamaxima_2
@onready var stamina_dren_2: ProgressBar = $VBoxContainer2/Stamina_dren_2
@onready var velocidade_2: ProgressBar = $VBoxContainer2/velocidade_2
@onready var base_2: ProgressBar = $VBoxContainer2/base_2

@onready var forca_stickada_2_label: Label = $VBoxContainer2/ForcaStickada_2/Label
@onready var staminamaxima_2_label: Label = $VBoxContainer2/Staminamaxima_2/Label
@onready var stamina_dren_2_label: Label = $VBoxContainer2/Stamina_dren_2/Label
@onready var velocidade_2_label: Label = $VBoxContainer2/velocidade_2/Label
@onready var base_2_label: Label = $VBoxContainer2/base_2/Label





@export var status : Array[StatusData]

var player_1_idx : int = 0
var player_2_idx : int = 0



func set_data_from_setup_1(data:StatusData):
	forcaStickada_1.value=data.maxima_forca_stickada
	forcaSticakda_1_label.text=str(int(data.maxima_forca_stickada*100))+"/"+str(200)
	
	
	stamina_maximatempo_1.value=data.max_stamina
	stamina_maximatempo_1_Label.text=str(int(data.max_stamina))+"/"+str(200)
	
	stamina_dren_1.value=data.stamina_drain_rate
	stamina_dren_1_label.text=str(int(data.stamina_drain_rate))+"/"+str(50)
	
	velocidade_1.value=data.velocidade_corrida
	velocidade_1_label.text=str(int(data.velocidade_corrida))+"/"+str(1000)
	
	base_1.value=data.velocidade_base
	base_1_label.text=str(int(data.velocidade_base))+"/"+str(1000)


func set_data_from_setup_2(data:StatusData):
	forca_stickada_2.value=data.maxima_forca_stickada
	forca_stickada_2_label.text=str(int(data.maxima_forca_stickada*100))+"/"+str(200)
	
	
	staminamaxima_2.value=data.max_stamina
	staminamaxima_2_label.text=str(int(data.max_stamina))+"/"+str(200)
	
	stamina_dren_2.value=data.stamina_drain_rate
	stamina_dren_2_label.text=str(int(data.stamina_drain_rate))+"/"+str(50)
	
	velocidade_2.value=data.velocidade_corrida
	velocidade_2_label.text=str(int(data.velocidade_corrida))+"/"+str(1000)
	
	base_2.value=data.velocidade_base
	base_2_label.text=str(int(data.velocidade_base))+"/"+str(1000)



func _ready() :
	set_data_from_setup_1(status[0])
	set_data_from_setup_2(status[0])
	change_text()



func next_pressed(player_number:int):
	match player_number:
		1:player_1_idx=(player_1_idx+1)%status.size()
		2:player_2_idx=(player_2_idx+1)%status.size()
	change_text()





func change_text():
	selected_1.text=status[player_1_idx].Name
	selected_2.text=status[player_2_idx].Name
	set_data_from_setup_1(status[player_1_idx])
	set_data_from_setup_2(status[player_2_idx])

func _on_start_pressed() -> void:
	MatchManager.player_1_data=status[player_1_idx]
	MatchManager.player_2_data=status[player_2_idx]
	get_tree().change_scene_to_file("res://Campos/mapa_1v1.tscn")




func _on_back_pressed(player_number:int):
	match player_number:
		1:player_1_idx=(player_1_idx-1) if player_1_idx - 1>= 0 else status.size()-1
		2:player_2_idx=(player_2_idx-1) if player_2_idx - 1>= 0 else status.size()-1
	change_text()


func _on_voltar_pressed() -> void:
	get_tree().change_scene_to_file("res://Menus/modos_de_jogo.tscn")
