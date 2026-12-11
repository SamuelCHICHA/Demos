-- Delegation rules the database enforces, whatever code writes the rows.
-- A delegate carries at most 10 votes besides their own, and votes can't
-- be passed on: a delegate can't delegate, and someone who delegated can't
-- carry votes.
CREATE FUNCTION check_delegation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Two delegations touching the same people wait for each other, so
  -- the counts below stay true. Locks are taken in a fixed order.
  PERFORM pg_advisory_xact_lock(least(hashtext(NEW.delegator_id), hashtext(NEW.delegate_id)));
  PERFORM pg_advisory_xact_lock(greatest(hashtext(NEW.delegator_id), hashtext(NEW.delegate_id)));

  IF EXISTS (
    SELECT 1 FROM delegations
    WHERE delegator_id = NEW.delegate_id AND ended_at IS NULL AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'A delegate cannot delegate their vote'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'delegations_no_passing_on';
  END IF;

  IF EXISTS (
    SELECT 1 FROM delegations
    WHERE delegate_id = NEW.delegator_id AND ended_at IS NULL AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'Someone carrying votes cannot delegate'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'delegations_no_passing_on';
  END IF;

  IF (
    SELECT count(*) FROM delegations
    WHERE delegate_id = NEW.delegate_id AND ended_at IS NULL AND id <> NEW.id
  ) >= 10 THEN
    RAISE EXCEPTION 'A delegate carries at most 10 votes'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'delegations_at_most_10';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER delegations_rules
BEFORE INSERT OR UPDATE OF delegator_id, delegate_id, ended_at ON delegations
FOR EACH ROW WHEN (NEW.ended_at IS NULL)
EXECUTE FUNCTION check_delegation();
