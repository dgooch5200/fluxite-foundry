import { useId } from "react";
import { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { CodexId, EntityId } from "app/persistentState";
import { useAuthoringLocale } from "app/store";
import { FieldSet } from "components/FieldSet";
import {
  ListItemsEditor,
  ListItemsEditorLabels,
} from "components/ListItemsEditor";
import { SmallIconButton } from "components/SmallIconButton";
import { TagOptions, TagSelector } from "components/TagSelector";
import { ValidatedInput } from "components/ValidatedInput";
import { Button } from "components/scn-ui/Button";
import { Label } from "components/scn-ui/Label";
import { validateNewItemId } from "utils/inputValidation";
import {
  addControlGroup,
  addControlGroupsStructure,
  changeControlGroupsStructureCodexId,
  deleteControlGroup,
  deleteControlGroupsStructure,
  MemberKind,
  setControlGroupMembers,
  setControlGroupName,
  useControlGroup,
  useControlGroupMembers,
  useControlGroupsStructure,
  useControlGroupsStructures,
  useMemberCandidates,
  useMembersOfOtherGroups,
} from "./state";

const LABELS: ListItemsEditorLabels = {
  add: msg({
    id: "deviceClassEditor.controlGroups.list.add",
    message: "Add Control Groups",
  }),
  delete: msg({
    id: "deviceClassEditor.controlGroups.list.delete",
    message: "Delete Control Groups",
  }),
  emptyState: msg({
    id: "deviceClassEditor.controlGroups.list.emptyState",
    message: "Add control groups to start editing",
  }),
  selectPrompt: msg({
    id: "deviceClassEditor.controlGroups.list.selectPrompt",
    message: "Select control groups to start editing",
  }),
};

const MESSAGES = {
  group: msg({
    id: "deviceClassEditor.controlGroups.group",
    comment: "{number} is the group's position, such as 2, or 2.1 when nested.",
    message: "Group {number}",
  }),
  deleteGroup: msg({
    id: "deviceClassEditor.controlGroups.deleteGroup",
    message: "Delete Group {number}",
  }),
  inAnotherGroup: msg({
    id: "deviceClassEditor.controlGroups.inAnotherGroup",
    comment: "Heads the items that will move here from the group they are in.",
    message: "In another group",
  }),
};

const MEMBER_MESSAGES: Record<
  MemberKind,
  {
    label: MessageDescriptor;
    add: MessageDescriptor;
    missing: MessageDescriptor;
  }
> = {
  parameters: {
    label: msg({
      id: "deviceClassEditor.controlGroups.parameters",
      message: "Parameters",
    }),
    add: msg({
      id: "deviceClassEditor.controlGroups.addParameter",
      message: "Add Parameter",
    }),
    missing: msg({
      id: "deviceClassEditor.controlGroups.parameterMissing",
      message: "The device class has no such parameter",
    }),
  },
  commands: {
    label: msg({
      id: "deviceClassEditor.controlGroups.commands",
      message: "Commands",
    }),
    add: msg({
      id: "deviceClassEditor.controlGroups.addCommand",
      message: "Add Command",
    }),
    missing: msg({
      id: "deviceClassEditor.controlGroups.commandMissing",
      message: "The device class has no such command",
    }),
  },
};

export const ControlGroupsEditor = () => {
  const structures = useControlGroupsStructures();

  return (
    <ListItemsEditor
      editors={structures}
      labels={LABELS}
      onAddItem={addControlGroupsStructure}
      onDeleteItem={(structure) => deleteControlGroupsStructure(structure.id)}
      renderActiveEditor={(structure) => (
        <StructureEditor
          id={structure.id}
          otherCodexIds={structures
            .filter((other) => other.id !== structure.id)
            .map((other) => other.codexId)}
        />
      )}
    />
  );
};

interface StructureEditorProps {
  id: EntityId;
  otherCodexIds: string[];
}

const StructureEditor = ({ id, otherCodexIds }: StructureEditorProps) => {
  const idPrefix = useId();
  const structure = useControlGroupsStructure(id);

  if (!structure) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      <FieldSet>
        <Label htmlFor={`${idPrefix}-id`}>
          <Trans id="deviceClassEditor.controlGroups.id">ID</Trans>
        </Label>
        <ValidatedInput
          id={`${idPrefix}-id`}
          value={structure.codexId}
          onConfirm={(newValue) =>
            changeControlGroupsStructureCodexId(id, CodexId(newValue))
          }
          validator={(input) => validateNewItemId(input, otherCodexIds)}
        />
      </FieldSet>
      {structure.groups.map((groupId, index) => (
        <GroupEditor
          key={groupId}
          structureId={id}
          id={groupId}
          number={`${index + 1}`}
        />
      ))}
      <Button
        variant="outline"
        className="self-start"
        onClick={() => addControlGroup(id)}
      >
        <PlusIcon />
        <Trans id="deviceClassEditor.controlGroups.addGroup">Add Group</Trans>
      </Button>
    </div>
  );
};

interface GroupEditorProps {
  structureId: EntityId;
  id: EntityId;
  number: string;
}

const GroupEditor = ({ structureId, id, number }: GroupEditorProps) => {
  const { _ } = useLingui();
  const idPrefix = useId();
  const locale = useAuthoringLocale();
  const group = useControlGroup(id);

  if (!group) {
    return null;
  }

  return (
    <div
      role="group"
      aria-labelledby={`${idPrefix}-title`}
      className="flex flex-col gap-4 rounded-lg border p-4"
    >
      <div className="flex items-center justify-between">
        <div id={`${idPrefix}-title`} className="font-semibold">
          {_({ ...MESSAGES.group, values: { number } })}
        </div>
        <SmallIconButton
          aria-label={_({ ...MESSAGES.deleteGroup, values: { number } })}
          onClick={() => deleteControlGroup(id)}
        >
          <Trash2Icon />
        </SmallIconButton>
      </div>
      <FieldSet>
        <Label htmlFor={`${idPrefix}-name`}>
          <Trans id="deviceClassEditor.controlGroups.name">Name</Trans>
        </Label>
        <ValidatedInput
          id={`${idPrefix}-name`}
          value={group.name}
          onConfirm={(newValue) => setControlGroupName(id, newValue, locale)}
        />
      </FieldSet>
      <MemberSelector
        structureId={structureId}
        groupId={id}
        kind="parameters"
      />
      <MemberSelector structureId={structureId} groupId={id} kind="commands" />
      {group.groups.map((childId, index) => (
        <GroupEditor
          key={childId}
          structureId={structureId}
          id={childId}
          number={`${number}.${index + 1}`}
        />
      ))}
      <Button
        size="sm"
        variant="outline"
        className="self-start"
        onClick={() => addControlGroup(id)}
      >
        <PlusIcon />
        <Trans id="deviceClassEditor.controlGroups.addNestedGroup">
          Add Nested Group
        </Trans>
      </Button>
    </div>
  );
};

interface MemberSelectorProps {
  structureId: EntityId;
  groupId: EntityId;
  kind: MemberKind;
}

const MemberSelector = ({
  structureId,
  groupId,
  kind,
}: MemberSelectorProps) => {
  const { _ } = useLingui();
  const labelId = useId();
  const members = useControlGroupMembers(groupId, kind);
  const candidates = useMemberCandidates(kind);
  const inOtherGroups = useMembersOfOtherGroups(structureId, groupId, kind);
  const messages = MEMBER_MESSAGES[kind];

  const search = (query: string): TagOptions => {
    const matches = candidates.filter((candidate) =>
      candidate.toLowerCase().includes(query.trim().toLowerCase()),
    );
    const isElsewhere = (match: string) => inOtherGroups.includes(match);
    return {
      options: [
        ...matches
          .filter((match) => !isElsewhere(match))
          .map((value) => ({ value })),
        ...matches
          .filter(isElsewhere)
          .map((value) => ({ value, group: _(MESSAGES.inAnotherGroup) })),
      ],
    };
  };

  return (
    <FieldSet>
      <Label id={labelId}>{_(messages.label)}</Label>
      <TagSelector
        aria-labelledby={labelId}
        values={members}
        search={search}
        onValuesChange={(values) =>
          setControlGroupMembers(structureId, groupId, kind, values)
        }
        validate={(value) =>
          candidates.includes(value) ? undefined : _(messages.missing)
        }
        addLabel={messages.add}
      />
    </FieldSet>
  );
};
