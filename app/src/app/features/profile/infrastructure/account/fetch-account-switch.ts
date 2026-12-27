import { AccountSwitch } from '../../application/account-ports';
import { EnvironmentFlag } from '../environment/environment-flag';

/** `accountEnabled`: el despliegue tiene API. Sin él no se ofrece entrar. */
export class FetchAccountSwitch extends AccountSwitch {
  private readonly flag = new EnvironmentFlag('accountEnabled');

  enabled(): Promise<boolean | null> {
    return this.flag.enabled();
  }
}
