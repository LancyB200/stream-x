import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

function PasswordInput({ id, ...props }) {

  const [visible, setVisible] = useState(false);

  return (
    <div className="input-wrap">
      <input id={id} className="input" type={visible ? "text" : "password"} {...props} />
      <button
        type="button"
        className="input-addon"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );

}

export default PasswordInput;
