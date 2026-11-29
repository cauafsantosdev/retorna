from typing import Any

from test_orders import Office
from test_orders import office as office


def create_template(office: Office, name: str = "Inspeção de bancada") -> dict[str, Any]:
    return office.write(
        "/checklist-templates",
        {
            "name": name,
            "service_id": office.record("catalog:diagnostico"),
            "items": [
                {"description": "Avaliar alimentação", "required": True},
                {"description": "Limpeza complementar", "required": False},
            ],
        },
        status=201,
    )


def test_template_permissions_scope_and_snapshot(office: Office) -> None:
    template = create_template(office)
    body = {key: template[key] for key in ("name", "service_id", "items")}
    office.write("/checklist-templates", body, role="attendant", status=403)
    office.write(
        "/checklist-templates",
        {**body, "service_id": office.record("catalog:ventoinha")},
        status=409,
    )
    office.write("/checklist-templates", {**body, "items": []}, status=422)
    office.read("/checklist-templates", role="technician", status=403)
    office.read("/checklist-templates?archived=true", role="attendant", status=403)
    assert office.read("/checklist-templates", role="foreign-admin") == []
    office.write(
        "/checklist-templates/" + template["id"],
        body,
        method="PUT",
        role="foreign-admin",
        status=404,
    )
    order = office.order(checklist_template_id=template["id"])
    path = "/orders/" + order["id"]
    assert order["checklist_name"] == template["name"]
    assert [(row["description"], row["position"]) for row in order["checklist_items"]] == [
        ("Avaliar alimentação", 0),
        ("Limpeza complementar", 1),
    ]
    changed = {"description": "Avaliar conector", "required": False}
    office.write(
        "/checklist-templates/" + template["id"],
        {
            **body,
            "name": "Modelo alterado",
            "items": [changed],
        },
        method="PUT",
    )
    assert office.read(path)["checklist_items"] == order["checklist_items"]
    assert office.read(path)["checklist_name"] == template["name"]
    new_order = office.order(checklist_template_id=template["id"])
    assert new_order["checklist_name"] == "Modelo alterado"
    assert new_order["checklist_items"][0]["description"] == changed["description"]
    office.write(
        "/checklist-templates/" + template["id"] + "/status", {"archived": True}, method="PUT"
    )
    assert all(row["id"] != template["id"] for row in office.read("/checklist-templates"))
    draft = office.order()
    office.write(
        f"/orders/{draft['id']}/checklist",
        {"checklist_template_id": template["id"]},
        method="PUT",
        status=409,
    )
    assert len(office.read(path)["checklist_items"]) == 2
    demo = office.read("/orders/" + office.record("order:checklist"))
    assert demo["checklist_name"] and len(demo["checklist_items"]) == 3


def test_selection_attribution_and_finalization(office: Office) -> None:
    first, second = create_template(office), create_template(office, "Revisão de bancada")
    order = office.order(checklist_template_id=first["id"])
    path = f"/orders/{order['id']}"
    select_path = path + "/checklist"
    data = {"checklist_template_id": second["id"]}
    office.write(select_path, data, method="PUT", role="technician", status=403)
    office.write(select_path, data, method="PUT", role="foreign-admin", status=404)
    wrong_service = office.record("checklist:diagnostico")
    auto = office.record("order:oficina")
    office.write(
        f"/orders/{auto}/checklist",
        {"checklist_template_id": wrong_service},
        method="PUT",
        status=409,
    )
    replacement = office.write(select_path, data, method="PUT", role="attendant")
    old_item = f"{select_path}/{order['checklist_items'][0]['id']}"
    office.write(old_item, {"completed": True}, method="PUT", role="technician", status=404)
    item_id = replacement["checklist_items"][0]["id"]
    item_path = f"{select_path}/{item_id}"
    another = office.order()
    office.write(
        f"/orders/{another['id']}/checklist/{item_id}",
        {"completed": True},
        method="PUT",
        role="technician",
        status=404,
    )
    outcome = office.write(path + "/finish", role="technician", status=409)
    assert outcome["error"]["code"] == "checklist_incomplete"
    payload = {"completed": False, "observation": "Primeira medição registrada."}
    note = office.write(item_path, payload, method="PUT", role="technician")
    assert note["checklist_locked"]
    assert note["checklist_items"][0]["completed_at"] is None
    denied = office.write(select_path, {"checklist_template_id": None}, method="PUT", status=409)
    assert denied["error"]["code"] == "checklist_filled"

    payload["completed"] = True
    checked = office.write(item_path, payload, method="PUT", role="technician")
    item = checked["checklist_items"][0]
    assert item["completed_by_name"] == "Operador technician"
    assert item["completed_by"] and item["completed_at"]
    payload["observation"] = "Revisão da observação."
    revised = office.write(item_path, payload, method="PUT")["checklist_items"][0]
    assert revised["completed_by"] == item["completed_by"]
    assert revised["completed_at"] == item["completed_at"]
    office.write(item_path, {"completed": False}, method="PUT", role="technician")
    office.write(path + "/finish", role="technician", status=409)
    office.write(item_path, payload, method="PUT", role="technician")
    finished = office.write(path + "/finish", role="technician")
    assert finished["status"] == "finished"
    assert finished["checklist_items"][1]["completed_at"] is None
    office.write(item_path, payload, method="PUT", role="technician", status=409)
    office.write(select_path, data, method="PUT", status=409)
    assert office.write(path + "/finish", role="technician")["closed_at"] == finished["closed_at"]

    office.write(f"/orders/{another['id']}/checklist", data, method="PUT")
    office.write(f"/orders/{another['id']}/cancel", {"reason": "Solicitação fictícia."})
    office.write(f"/orders/{another['id']}/checklist", data, method="PUT", status=409)
